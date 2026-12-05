import cron from "node-cron";
import { db } from "../db/store.js";
import { convertCurrency } from "./fx.js";
import { BudgetRecord, TransactionRecord } from "../types.js";

export interface BudgetStatus {
  budget: BudgetRecord;
  categoryName: string;
  categoryColor: string;
  spentBase: number;
  limitBase: number;
  remainingBase: number;
  percentUsed: number;
  status: "healthy" | "warning" | "exceeded";
  projectedBase: number;
}

export function getPeriodRange(period: "monthly" | "weekly", refDate = new Date()) {
  const start = new Date(refDate);
  const end = new Date(refDate);

  if (period === "weekly") {
    const day = start.getDay();
    const diff = day === 0 ? 6 : day - 1;
    start.setDate(start.getDate() - diff);
    start.setHours(0, 0, 0, 0);
    end.setTime(start.getTime());
    end.setDate(end.getDate() + 6);
    end.setHours(23, 59, 59, 999);
  } else {
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
    end.setMonth(end.getMonth() + 1, 0);
    end.setHours(23, 59, 59, 999);
  }

  return { start, end };
}

export async function computeBudgetStatuses(userId: string): Promise<BudgetStatus[]> {
  const [user, budgets, categories, txns] = await Promise.all([
    db.findUserById(userId),
    db.listBudgets(userId),
    db.listCategories(userId),
    db.listTransactions(userId),
  ]);

  const baseCurrency = user?.currency || "INR";
  const now = new Date();

  return budgets.map((b) => {
    const { start, end } = getPeriodRange(b.period, now);
    const { amountBase: limitBase } = convertCurrency(b.amount, b.currency, baseCurrency);

    const matchingTxns = txns.filter((t: TransactionRecord) => {
      if (t.type !== "EXPENSE") return false;
      const d = new Date(t.date);
      if (d < start || d > end) return false;
      if (b.categoryId && t.categoryId !== b.categoryId) return false;
      return true;
    });

    const spentBase = Number(
      matchingTxns.reduce((sum, t) => sum + Math.abs(t.amountBase), 0).toFixed(2)
    );
    const remainingBase = Number((limitBase - spentBase).toFixed(2));
    const percentUsed = limitBase > 0 ? Number(((spentBase / limitBase) * 100).toFixed(1)) : 0;

    const elapsedDays = Math.max(
      1,
      Math.ceil((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
    );
    const totalDays = Math.max(
      1,
      Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
    );
    const projectedBase = Number(((spentBase / elapsedDays) * totalDays).toFixed(2));

    const cat = b.categoryId ? categories.find((c) => c.id === b.categoryId) : null;
    const status: BudgetStatus["status"] =
      percentUsed >= 100 ? "exceeded" : percentUsed >= b.alertThreshold ? "warning" : "healthy";

    return {
      budget: b,
      categoryName: cat?.name ?? "Overall Monthly Cap",
      categoryColor: cat?.color ?? "#6366f1",
      spentBase,
      limitBase,
      remainingBase,
      percentUsed,
      status,
      projectedBase,
    };
  });
}

export async function checkBudgetAlertsForUser(userId: string): Promise<void> {
  const [statuses, existing] = await Promise.all([
    computeBudgetStatuses(userId),
    db.listNotifications(userId),
  ]);

  const recentThresholdWindow = Date.now() - 1000 * 60 * 60 * 24;

  for (const s of statuses) {
    if (s.status === "healthy") continue;

    const title =
      s.status === "exceeded"
        ? `${s.categoryName} Budget Exceeded (${s.percentUsed}%)`
        : `${s.categoryName} Budget at ${s.percentUsed}%`;

    const alreadyNotified = existing.some(
      (n) =>
        n.title.startsWith(s.categoryName) &&
        new Date(n.createdAt).getTime() > recentThresholdWindow
    );
    if (alreadyNotified) continue;

    await db.createNotification({
      userId,
      title,
      message: `Spent ${s.spentBase} vs limit ${s.limitBase} (${s.budget.currency}). Projected end-of-period spend: ${s.projectedBase}.`,
      severity: s.status === "exceeded" ? "danger" : "warning",
      read: false,
    });
  }
}

export function computeNextRunDate(pattern: string, fromDate: Date): Date {
  const next = new Date(fromDate);
  const p = pattern.toLowerCase().trim();

  if (p.startsWith("daily")) {
    next.setDate(next.getDate() + 1);
    return next;
  }
  if (p.startsWith("weekly")) {
    next.setDate(next.getDate() + 7);
    return next;
  }
  if (p.startsWith("yearly")) {
    next.setFullYear(next.getFullYear() + 1);
    return next;
  }
  // monthly:DD or default monthly
  next.setMonth(next.getMonth() + 1);
  const parts = p.split(":");
  if (parts[0] === "monthly" && parts[1]) {
    const day = Number(parts[1]);
    if (Number.isInteger(day) && day >= 1 && day <= 28) {
      next.setDate(day);
    }
  }
  return next;
}

export async function processDueRecurringRules(targetUserId?: string): Promise<number> {
  const now = new Date();
  const rules = await db.listRecurring(targetUserId);
  let processed = 0;

  for (const rule of rules) {
    if (!rule.active) continue;
    if (new Date(rule.nextRun) > now) continue;

    const user = await db.findUserById(rule.userId);
    const baseCurrency = user?.currency || "INR";
    const { amountBase, fxRateUsed } = convertCurrency(rule.amount, rule.currency, baseCurrency);

    await db.createTransaction({
      userId: rule.userId,
      accountId: rule.accountId,
      amount: rule.amount,
      currency: rule.currency,
      amountBase,
      fxRateUsed,
      type: rule.type,
      description: rule.description || "Recurring Transaction",
      merchant: rule.description || "Recurring",
      categoryId: rule.categoryId,
      date: now.toISOString(),
      source: "recurring",
      recurringId: rule.id,
      tags: ["recurring"],
    });

    const nextRun = computeNextRunDate(rule.pattern, now);
    await db.updateRecurring(rule.userId, rule.id, {
      lastRun: now.toISOString(),
      nextRun: nextRun.toISOString(),
    });

    await db.createNotification({
      userId: rule.userId,
      title: `Recurring ${rule.type === "INCOME" ? "Income" : "Expense"} Executed`,
      message: `${rule.description || "Recurring rule"} (${rule.amount} ${rule.currency}) was recorded automatically.`,
      severity: "info",
      read: false,
    });

    await checkBudgetAlertsForUser(rule.userId);
    processed += 1;
  }

  return processed;
}

let cronStarted = false;
export function startRecurringWorker() {
  if (cronStarted || process.env.NODE_ENV === "test") return;
  cronStarted = true;
  // Daily at 06:00 AM server time
  cron.schedule("0 6 * * *", async () => {
    try {
      const count = await processDueRecurringRules();
      if (count > 0) {
        console.log(`[Worker] Processed ${count} due recurring rules`);
      }
    } catch (err) {
      console.error("[Worker] Error processing recurring rules:", err);
    }
  });
}
