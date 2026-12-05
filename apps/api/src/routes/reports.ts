import { Router } from "express";
import { db } from "../db/store.js";
import { AuthenticatedRequest, requireAuth } from "../middleware/auth.js";
import { computeBudgetStatuses } from "../services/recurring.js";

const router = Router();
router.use(requireAuth);

router.get("/summary", async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const [user, txns, accounts, budgets] = await Promise.all([
      db.findUserById(userId),
      db.listTransactions(userId),
      db.listAccounts(userId),
      computeBudgetStatuses(userId),
    ]);

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);

    const currentTxns = txns.filter((t) => new Date(t.date) >= monthStart);
    const prevTxns = txns.filter((t) => {
      const d = new Date(t.date);
      return d >= prevMonthStart && d <= prevMonthEnd;
    });

    const monthIncome = currentTxns
      .filter((t) => t.type === "INCOME")
      .reduce((s, t) => s + t.amountBase, 0);
    const monthSpend = currentTxns
      .filter((t) => t.type === "EXPENSE")
      .reduce((s, t) => s + t.amountBase, 0);

    const prevMonthSpend = prevTxns
      .filter((t) => t.type === "EXPENSE")
      .reduce((s, t) => s + t.amountBase, 0);

    const net = Number((monthIncome - monthSpend).toFixed(2));
    const savingsRate = monthIncome > 0 ? Number((((monthIncome - monthSpend) / monthIncome) * 100).toFixed(1)) : 0;
    const spendDeltaPct =
      prevMonthSpend > 0 ? Number((((monthSpend - prevMonthSpend) / prevMonthSpend) * 100).toFixed(1)) : 0;

    const overallBudget = budgets.find((b) => !b.budget.categoryId);
    const daysRemaining = Math.max(
      1,
      new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1
    );
    const safeDailySpend = overallBudget
      ? Math.max(0, Number((overallBudget.remainingBase / daysRemaining).toFixed(2)))
      : 0;

    return res.json({
      baseCurrency: user?.currency || "INR",
      monthIncome: Number(monthIncome.toFixed(2)),
      monthSpend: Number(monthSpend.toFixed(2)),
      prevMonthSpend: Number(prevMonthSpend.toFixed(2)),
      spendDeltaPct,
      net,
      savingsRate,
      safeDailySpend,
      transactionCount: currentTxns.length,
      accountCount: accounts.length,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/cashflow", async (req: AuthenticatedRequest, res, next) => {
  try {
    const months = Math.min(12, Math.max(3, Number(req.query.months || 6)));
    const txns = await db.listTransactions(req.user!.id);
    const now = new Date();
    const series: Array<{ month: string; income: number; expense: number; net: number }> = [];

    for (let i = months - 1; i >= 0; i--) {
      const ref = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const start = new Date(ref.getFullYear(), ref.getMonth(), 1);
      const end = new Date(ref.getFullYear(), ref.getMonth() + 1, 0, 23, 59, 59, 999);
      const label = ref.toLocaleString("en-US", { month: "short", year: "2-digit" });

      const monthTxns = txns.filter((t) => {
        const d = new Date(t.date);
        return d >= start && d <= end;
      });

      const income = Number(
        monthTxns.filter((t) => t.type === "INCOME").reduce((s, t) => s + t.amountBase, 0).toFixed(2)
      );
      const expense = Number(
        monthTxns.filter((t) => t.type === "EXPENSE").reduce((s, t) => s + t.amountBase, 0).toFixed(2)
      );

      series.push({ month: label, income, expense, net: Number((income - expense).toFixed(2)) });
    }

    return res.json(series);
  } catch (err) {
    next(err);
  }
});

router.get("/categories", async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const [txns, categories] = await Promise.all([
      db.listTransactions(userId),
      db.listCategories(userId),
    ]);

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const catMap = new Map(categories.map((c) => [c.id, c]));
    const totals = new Map<string, { name: string; color: string; amount: number; count: number }>();

    for (const t of txns) {
      if (t.type !== "EXPENSE" || new Date(t.date) < monthStart) continue;
      const cat = t.categoryId ? catMap.get(t.categoryId) : null;
      const key = cat?.id ?? "uncategorized";
      const existing = totals.get(key) ?? {
        name: cat?.name ?? "Uncategorized",
        color: cat?.color ?? "#94a3b8",
        amount: 0,
        count: 0,
      };
      existing.amount = Number((existing.amount + t.amountBase).toFixed(2));
      existing.count += 1;
      totals.set(key, existing);
    }

    const result = Array.from(totals.values()).sort((a, b) => b.amount - a.amount);
    return res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get("/insights", async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const [user, txns, categories, budgets] = await Promise.all([
      db.findUserById(userId),
      db.listTransactions(userId),
      db.listCategories(userId),
      computeBudgetStatuses(userId),
    ]);

    const base = user?.currency || "INR";
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthExpenses = txns.filter((t) => t.type === "EXPENSE" && new Date(t.date) >= monthStart);
    const totalSpend = monthExpenses.reduce((s, t) => s + t.amountBase, 0);

    const insights: Array<{ type: "tip" | "warning" | "positive"; title: string; detail: string }> = [];

    // Foreign currency exposure insight
    const foreignTxns = monthExpenses.filter((t) => t.currency !== base);
    if (foreignTxns.length > 0) {
      const foreignTotal = foreignTxns.reduce((s, t) => s + t.amountBase, 0);
      insights.push({
        type: "tip",
        title: "Multi-Currency Spend Detected",
        detail: `${foreignTxns.length} foreign-currency transaction(s) totaled ${foreignTotal.toFixed(2)} ${base} after FX conversion.`,
      });
    }

    // Top category concentration
    const catTotals = new Map<string, number>();
    for (const t of monthExpenses) {
      const k = t.categoryId || "uncat";
      catTotals.set(k, (catTotals.get(k) ?? 0) + t.amountBase);
    }
    const topEntry = Array.from(catTotals.entries()).sort((a, b) => b[1] - a[1])[0];
    if (topEntry && totalSpend > 0) {
      const catName = categories.find((c) => c.id === topEntry[0])?.name ?? "Uncategorized";
      const pct = ((topEntry[1] / totalSpend) * 100).toFixed(0);
      insights.push({
        type: "tip",
        title: `Top Spend Driver: ${catName}`,
        detail: `${catName} accounts for ${pct}% (${topEntry[1].toFixed(2)} ${base}) of your expenses this month.`,
      });
    }

    // Budget burn nudges
    const highBurn = budgets.filter((b) => b.status !== "healthy");
    for (const b of highBurn.slice(0, 2)) {
      insights.push({
        type: "warning",
        title: `${b.categoryName} at ${b.percentUsed}% of Budget`,
        detail: `At your current pace, projected spend is ${b.projectedBase.toFixed(0)} ${base} vs your ${b.limitBase.toFixed(0)} ${base} cap.`,
      });
    }

    if (insights.length === 0) {
      insights.push({
        type: "positive",
        title: "Healthy Cashflow Discipline",
        detail: "All budgets are tracking below alert thresholds with balanced category spend.",
      });
    }

    return res.json(insights);
  } catch (err) {
    next(err);
  }
});

router.get("/export.csv", async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const [txns, categories] = await Promise.all([
      db.listTransactions(userId),
      db.listCategories(userId),
    ]);
    const catMap = new Map(categories.map((c) => [c.id, c.name]));

    const header = "Date,Type,Merchant,Description,Category,Amount,Currency,AmountBase,Source\n";
    const lines = txns.map((t) => {
      const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
      return [
        t.date.slice(0, 10),
        t.type,
        esc(t.merchant || ""),
        esc(t.description || ""),
        esc(t.categoryId ? catMap.get(t.categoryId) ?? "" : "Uncategorized"),
        t.amount,
        t.currency,
        t.amountBase,
        t.source,
      ].join(",");
    });

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="spendwise-transactions.csv"');
    return res.send(header + lines.join("\n"));
  } catch (err) {
    next(err);
  }
});

export default router;
