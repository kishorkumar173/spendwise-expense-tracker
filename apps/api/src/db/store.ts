import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";
import {
  AccountRecord,
  BudgetRecord,
  CategoryRecord,
  CategoryRuleRecord,
  NotificationRecord,
  RecurringRuleRecord,
  TransactionRecord,
  UserRecord,
} from "../types.js";
import {
  createDemoSeedSnapshot,
  DEFAULT_CATEGORIES,
  LocalDbSnapshot,
  uid,
} from "./seedData.js";

const DATA_DIR = path.resolve(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "db.json");

let prisma: PrismaClient | null = null;
let mode: "prisma" | "local" = "local";
let localCache: LocalDbSnapshot | null = null;
let initialized = false;

function ensureLocalDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function saveLocal(db: LocalDbSnapshot) {
  localCache = db;
  if (process.env.NODE_ENV === "test") return;
  ensureLocalDir();
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), "utf8");
}

async function getLocal(): Promise<LocalDbSnapshot> {
  if (localCache) return localCache;
  if (process.env.NODE_ENV !== "test" && fs.existsSync(DATA_FILE)) {
    try {
      const raw = fs.readFileSync(DATA_FILE, "utf8");
      localCache = JSON.parse(raw) as LocalDbSnapshot;
      return localCache;
    } catch {
      // Fall through to re-seed
    }
  }
  const seeded = await createDemoSeedSnapshot();
  saveLocal(seeded);
  return seeded;
}

export async function resetTestStore() {
  const seeded = await createDemoSeedSnapshot();
  localCache = seeded;
}

export async function initDatabase(): Promise<"prisma" | "local"> {
  if (initialized) return mode;
  const localPref = (process.env.LOCAL_DB || "auto").toLowerCase();

  if (localPref !== "true" && process.env.NODE_ENV !== "test") {
    try {
      const client = new PrismaClient();
      await client.$connect();
      await client.$queryRaw`SELECT 1`;
      prisma = client;
      mode = "prisma";
      initialized = true;
      await seedPrismaIfEmpty(client);
      console.log("[DB] Connected to PostgreSQL via Prisma");
      return mode;
    } catch (err) {
      if (localPref === "false") {
        throw err;
      }
      console.log("[DB] PostgreSQL unavailable — using persistent local JSON store (.data/db.json)");
    }
  }

  await getLocal();
  mode = "local";
  initialized = true;
  return mode;
}

export function getDbMode(): "prisma" | "local" {
  return mode;
}

async function seedPrismaIfEmpty(client: PrismaClient) {
  const count = await client.user.count();
  if (count > 0) return;

  const snap = await createDemoSeedSnapshot();
  for (const u of snap.users) {
    await client.user.create({
      data: {
        id: u.id,
        email: u.email,
        password: u.password,
        name: u.name,
        currency: u.currency,
        createdAt: new Date(u.createdAt),
      },
    });
  }
  for (const a of snap.accounts) {
    await client.account.create({
      data: {
        id: a.id,
        userId: a.userId,
        name: a.name,
        type: a.type,
        currency: a.currency,
        balance: a.balance,
        createdAt: new Date(a.createdAt),
      },
    });
  }
  for (const c of snap.categories) {
    await client.category.create({ data: c });
  }
  for (const t of snap.transactions) {
    await client.transaction.create({
      data: {
        ...t,
        date: new Date(t.date),
        createdAt: new Date(t.createdAt),
      },
    });
  }
  for (const b of snap.budgets) {
    await client.budget.create({
      data: {
        ...b,
        startOn: new Date(b.startOn),
        createdAt: new Date(b.createdAt),
      },
    });
  }
  for (const r of snap.recurringRules) {
    await client.recurringRule.create({
      data: {
        ...r,
        nextRun: new Date(r.nextRun),
        lastRun: r.lastRun ? new Date(r.lastRun) : null,
        createdAt: new Date(r.createdAt),
      },
    });
  }
  for (const n of snap.notifications) {
    await client.notification.create({
      data: {
        ...n,
        createdAt: new Date(n.createdAt),
      },
    });
  }
  for (const cr of snap.categoryRules) {
    await client.categoryRule.create({
      data: {
        ...cr,
        createdAt: new Date(cr.createdAt),
      },
    });
  }
}

export const db = {
  // Users
  async findUserByEmail(email: string): Promise<UserRecord | null> {
    if (mode === "prisma" && prisma) {
      const u = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
      return u ? { ...u, createdAt: u.createdAt.toISOString() } : null;
    }
    const store = await getLocal();
    return store.users.find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null;
  },

  async findUserById(id: string): Promise<UserRecord | null> {
    if (mode === "prisma" && prisma) {
      const u = await prisma.user.findUnique({ where: { id } });
      return u ? { ...u, createdAt: u.createdAt.toISOString() } : null;
    }
    const store = await getLocal();
    return store.users.find((u) => u.id === id) ?? null;
  },

  async createUserWithDefaults(input: {
    email: string;
    password: string;
    name?: string | null;
    currency?: string;
  }): Promise<UserRecord> {
    const email = input.email.toLowerCase();
    const currency = (input.currency || "INR").toUpperCase();
    const user: UserRecord = {
      id: uid("usr"),
      email,
      password: input.password,
      name: input.name ?? null,
      currency,
      createdAt: new Date().toISOString(),
    };

    if (mode === "prisma" && prisma) {
      const created = await prisma.user.create({
        data: {
          id: user.id,
          email: user.email,
          password: user.password,
          name: user.name,
          currency: user.currency,
        },
      });
      await prisma.category.createMany({
        data: DEFAULT_CATEGORIES.map((c) => ({
          userId: created.id,
          name: c.name,
          type: c.type,
          icon: c.icon,
          color: c.color,
        })),
      });
      await prisma.account.create({
        data: {
          userId: created.id,
          name: "Primary Bank Account",
          type: "BANK",
          currency,
          balance: 0,
        },
      });
      return { ...created, createdAt: created.createdAt.toISOString() };
    }

    const store = await getLocal();
    store.users.push(user);
    for (const c of DEFAULT_CATEGORIES) {
      store.categories.push({
        id: uid("cat"),
        userId: user.id,
        name: c.name,
        type: c.type,
        icon: c.icon,
        color: c.color,
      });
    }
    store.accounts.push({
      id: uid("acc"),
      userId: user.id,
      name: "Primary Bank Account",
      type: "BANK",
      currency,
      balance: 0,
      createdAt: new Date().toISOString(),
    });
    saveLocal(store);
    return user;
  },

  async updateUser(id: string, updates: { name?: string | null; currency?: string }): Promise<UserRecord | null> {
    if (mode === "prisma" && prisma) {
      const u = await prisma.user.update({ where: { id }, data: updates });
      return { ...u, createdAt: u.createdAt.toISOString() };
    }
    const store = await getLocal();
    const user = store.users.find((u) => u.id === id);
    if (!user) return null;
    if (updates.name !== undefined) user.name = updates.name;
    if (updates.currency !== undefined) user.currency = updates.currency.toUpperCase();
    saveLocal(store);
    return user;
  },

  // Accounts
  async listAccounts(userId: string): Promise<AccountRecord[]> {
    if (mode === "prisma" && prisma) {
      const rows = await prisma.account.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
      return rows.map((r) => ({ ...r, balance: Number(r.balance), createdAt: r.createdAt.toISOString() }));
    }
    const store = await getLocal();
    return store.accounts.filter((a) => a.userId === userId);
  },

  async createAccount(data: Omit<AccountRecord, "id" | "createdAt">): Promise<AccountRecord> {
    const rec: AccountRecord = { ...data, id: uid("acc"), createdAt: new Date().toISOString() };
    if (mode === "prisma" && prisma) {
      const created = await prisma.account.create({ data: rec });
      return { ...created, balance: Number(created.balance), createdAt: created.createdAt.toISOString() };
    }
    const store = await getLocal();
    store.accounts.push(rec);
    saveLocal(store);
    return rec;
  },

  async deleteAccount(userId: string, id: string): Promise<boolean> {
    if (mode === "prisma" && prisma) {
      const res = await prisma.account.deleteMany({ where: { id, userId } });
      return res.count > 0;
    }
    const store = await getLocal();
    const before = store.accounts.length;
    store.accounts = store.accounts.filter((a) => !(a.id === id && a.userId === userId));
    saveLocal(store);
    return store.accounts.length < before;
  },

  // Categories & Rules
  async listCategories(userId: string): Promise<CategoryRecord[]> {
    if (mode === "prisma" && prisma) {
      return prisma.category.findMany({ where: { userId }, orderBy: { name: "asc" } });
    }
    const store = await getLocal();
    return store.categories.filter((c) => c.userId === userId);
  },

  async createCategory(data: Omit<CategoryRecord, "id">): Promise<CategoryRecord> {
    const rec: CategoryRecord = { ...data, id: uid("cat") };
    if (mode === "prisma" && prisma) {
      return prisma.category.create({ data: rec });
    }
    const store = await getLocal();
    store.categories.push(rec);
    saveLocal(store);
    return rec;
  },

  async deleteCategory(userId: string, id: string): Promise<boolean> {
    if (mode === "prisma" && prisma) {
      const res = await prisma.category.deleteMany({ where: { id, userId } });
      return res.count > 0;
    }
    const store = await getLocal();
    const before = store.categories.length;
    store.categories = store.categories.filter((c) => !(c.id === id && c.userId === userId));
    saveLocal(store);
    return store.categories.length < before;
  },

  async listCategoryRules(userId: string): Promise<CategoryRuleRecord[]> {
    if (mode === "prisma" && prisma) {
      const rows = await prisma.categoryRule.findMany({ where: { userId }, orderBy: { priority: "desc" } });
      return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
    }
    const store = await getLocal();
    return store.categoryRules.filter((r) => r.userId === userId);
  },

  async createCategoryRule(data: Omit<CategoryRuleRecord, "id" | "createdAt">): Promise<CategoryRuleRecord> {
    const rec: CategoryRuleRecord = { ...data, id: uid("rule"), createdAt: new Date().toISOString() };
    if (mode === "prisma" && prisma) {
      const created = await prisma.categoryRule.create({ data: rec });
      return { ...created, createdAt: created.createdAt.toISOString() };
    }
    const store = await getLocal();
    store.categoryRules.push(rec);
    saveLocal(store);
    return rec;
  },

  async deleteCategoryRule(userId: string, id: string): Promise<boolean> {
    if (mode === "prisma" && prisma) {
      const res = await prisma.categoryRule.deleteMany({ where: { id, userId } });
      return res.count > 0;
    }
    const store = await getLocal();
    const before = store.categoryRules.length;
    store.categoryRules = store.categoryRules.filter((r) => !(r.id === id && r.userId === userId));
    saveLocal(store);
    return store.categoryRules.length < before;
  },

  // Transactions
  async listTransactions(userId: string): Promise<TransactionRecord[]> {
    if (mode === "prisma" && prisma) {
      const rows = await prisma.transaction.findMany({ where: { userId }, orderBy: { date: "desc" } });
      return rows.map((r) => ({
        ...r,
        amount: Number(r.amount),
        amountBase: Number(r.amountBase),
        fxRateUsed: Number(r.fxRateUsed),
        source: r.source as TransactionRecord["source"],
        date: r.date.toISOString(),
        createdAt: r.createdAt.toISOString(),
      }));
    }
    const store = await getLocal();
    return store.transactions
      .filter((t) => t.userId === userId)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  },

  async createTransaction(data: Omit<TransactionRecord, "id" | "createdAt">): Promise<TransactionRecord> {
    const rec: TransactionRecord = { ...data, id: uid("txn"), createdAt: new Date().toISOString() };
    if (mode === "prisma" && prisma) {
      const created = await prisma.transaction.create({
        data: {
          ...rec,
          date: new Date(rec.date),
          createdAt: new Date(rec.createdAt),
        },
      });
      if (rec.accountId) {
        const delta = rec.type === "INCOME" ? rec.amount : -rec.amount;
        await prisma.account.updateMany({
          where: { id: rec.accountId, userId: rec.userId },
          data: { balance: { increment: delta } },
        });
      }
      return {
        ...created,
        amount: Number(created.amount),
        amountBase: Number(created.amountBase),
        fxRateUsed: Number(created.fxRateUsed),
        source: created.source as TransactionRecord["source"],
        date: created.date.toISOString(),
        createdAt: created.createdAt.toISOString(),
      };
    }
    const store = await getLocal();
    store.transactions.push(rec);
    if (rec.accountId) {
      const acc = store.accounts.find((a) => a.id === rec.accountId && a.userId === rec.userId);
      if (acc) {
        acc.balance = Number((acc.balance + (rec.type === "INCOME" ? rec.amount : -rec.amount)).toFixed(2));
      }
    }
    saveLocal(store);
    return rec;
  },

  async updateTransaction(
    userId: string,
    id: string,
    updates: Partial<Omit<TransactionRecord, "id" | "userId" | "createdAt">>
  ): Promise<TransactionRecord | null> {
    if (mode === "prisma" && prisma) {
      const existing = await prisma.transaction.findFirst({ where: { id, userId } });
      if (!existing) return null;
      const updated = await prisma.transaction.update({
        where: { id },
        data: {
          ...updates,
          date: updates.date ? new Date(updates.date) : undefined,
        },
      });
      return {
        ...updated,
        amount: Number(updated.amount),
        amountBase: Number(updated.amountBase),
        fxRateUsed: Number(updated.fxRateUsed),
        source: updated.source as TransactionRecord["source"],
        date: updated.date.toISOString(),
        createdAt: updated.createdAt.toISOString(),
      };
    }
    const store = await getLocal();
    const txn = store.transactions.find((t) => t.id === id && t.userId === userId);
    if (!txn) return null;
    Object.assign(txn, updates);
    saveLocal(store);
    return txn;
  },

  async deleteTransaction(userId: string, id: string): Promise<boolean> {
    if (mode === "prisma" && prisma) {
      const res = await prisma.transaction.deleteMany({ where: { id, userId } });
      return res.count > 0;
    }
    const store = await getLocal();
    const before = store.transactions.length;
    store.transactions = store.transactions.filter((t) => !(t.id === id && t.userId === userId));
    saveLocal(store);
    return store.transactions.length < before;
  },

  // Budgets
  async listBudgets(userId: string): Promise<BudgetRecord[]> {
    if (mode === "prisma" && prisma) {
      const rows = await prisma.budget.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });
      return rows.map((r) => ({
        ...r,
        period: r.period as "monthly" | "weekly",
        amount: Number(r.amount),
        startOn: r.startOn.toISOString(),
        createdAt: r.createdAt.toISOString(),
      }));
    }
    const store = await getLocal();
    return store.budgets.filter((b) => b.userId === userId);
  },

  async createBudget(data: Omit<BudgetRecord, "id" | "createdAt">): Promise<BudgetRecord> {
    const rec: BudgetRecord = { ...data, id: uid("bgt"), createdAt: new Date().toISOString() };
    if (mode === "prisma" && prisma) {
      const created = await prisma.budget.create({
        data: { ...rec, startOn: new Date(rec.startOn), createdAt: new Date(rec.createdAt) },
      });
      return {
        ...created,
        period: created.period as "monthly" | "weekly",
        amount: Number(created.amount),
        startOn: created.startOn.toISOString(),
        createdAt: created.createdAt.toISOString(),
      };
    }
    const store = await getLocal();
    store.budgets.push(rec);
    saveLocal(store);
    return rec;
  },

  async updateBudget(userId: string, id: string, updates: Partial<BudgetRecord>): Promise<BudgetRecord | null> {
    if (mode === "prisma" && prisma) {
      const existing = await prisma.budget.findFirst({ where: { id, userId } });
      if (!existing) return null;
      const updated = await prisma.budget.update({
        where: { id },
        data: {
          amount: updates.amount,
          period: updates.period,
          alertThreshold: updates.alertThreshold,
          categoryId: updates.categoryId,
        },
      });
      return {
        ...updated,
        period: updated.period as "monthly" | "weekly",
        amount: Number(updated.amount),
        startOn: updated.startOn.toISOString(),
        createdAt: updated.createdAt.toISOString(),
      };
    }
    const store = await getLocal();
    const b = store.budgets.find((x) => x.id === id && x.userId === userId);
    if (!b) return null;
    Object.assign(b, updates);
    saveLocal(store);
    return b;
  },

  async deleteBudget(userId: string, id: string): Promise<boolean> {
    if (mode === "prisma" && prisma) {
      const res = await prisma.budget.deleteMany({ where: { id, userId } });
      return res.count > 0;
    }
    const store = await getLocal();
    const before = store.budgets.length;
    store.budgets = store.budgets.filter((b) => !(b.id === id && b.userId === userId));
    saveLocal(store);
    return store.budgets.length < before;
  },

  // Recurring Rules
  async listRecurring(userId?: string): Promise<RecurringRuleRecord[]> {
    if (mode === "prisma" && prisma) {
      const rows = await prisma.recurringRule.findMany({
        where: userId ? { userId } : undefined,
        orderBy: { nextRun: "asc" },
      });
      return rows.map((r) => ({
        ...r,
        amount: Number(r.amount),
        nextRun: r.nextRun.toISOString(),
        lastRun: r.lastRun ? r.lastRun.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      }));
    }
    const store = await getLocal();
    return userId ? store.recurringRules.filter((r) => r.userId === userId) : [...store.recurringRules];
  },

  async createRecurring(data: Omit<RecurringRuleRecord, "id" | "createdAt">): Promise<RecurringRuleRecord> {
    const rec: RecurringRuleRecord = { ...data, id: uid("rec"), createdAt: new Date().toISOString() };
    if (mode === "prisma" && prisma) {
      const created = await prisma.recurringRule.create({
        data: {
          ...rec,
          nextRun: new Date(rec.nextRun),
          lastRun: rec.lastRun ? new Date(rec.lastRun) : null,
          createdAt: new Date(rec.createdAt),
        },
      });
      return {
        ...created,
        amount: Number(created.amount),
        nextRun: created.nextRun.toISOString(),
        lastRun: created.lastRun ? created.lastRun.toISOString() : null,
        createdAt: created.createdAt.toISOString(),
      };
    }
    const store = await getLocal();
    store.recurringRules.push(rec);
    saveLocal(store);
    return rec;
  },

  async updateRecurring(userId: string, id: string, updates: Partial<RecurringRuleRecord>): Promise<RecurringRuleRecord | null> {
    if (mode === "prisma" && prisma) {
      const existing = await prisma.recurringRule.findFirst({ where: { id, userId } });
      if (!existing) return null;
      const updated = await prisma.recurringRule.update({
        where: { id },
        data: {
          ...updates,
          nextRun: updates.nextRun ? new Date(updates.nextRun) : undefined,
          lastRun: updates.lastRun ? new Date(updates.lastRun) : undefined,
        },
      });
      return {
        ...updated,
        amount: Number(updated.amount),
        nextRun: updated.nextRun.toISOString(),
        lastRun: updated.lastRun ? updated.lastRun.toISOString() : null,
        createdAt: updated.createdAt.toISOString(),
      };
    }
    const store = await getLocal();
    const rule = store.recurringRules.find((r) => r.id === id && r.userId === userId);
    if (!rule) return null;
    Object.assign(rule, updates);
    saveLocal(store);
    return rule;
  },

  async deleteRecurring(userId: string, id: string): Promise<boolean> {
    if (mode === "prisma" && prisma) {
      const res = await prisma.recurringRule.deleteMany({ where: { id, userId } });
      return res.count > 0;
    }
    const store = await getLocal();
    const before = store.recurringRules.length;
    store.recurringRules = store.recurringRules.filter((r) => !(r.id === id && r.userId === userId));
    saveLocal(store);
    return store.recurringRules.length < before;
  },

  // Notifications
  async listNotifications(userId: string): Promise<NotificationRecord[]> {
    if (mode === "prisma" && prisma) {
      const rows = await prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });
      return rows.map((r) => ({
        ...r,
        severity: r.severity as NotificationRecord["severity"],
        createdAt: r.createdAt.toISOString(),
      }));
    }
    const store = await getLocal();
    return store.notifications
      .filter((n) => n.userId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async createNotification(data: Omit<NotificationRecord, "id" | "createdAt">): Promise<NotificationRecord> {
    const rec: NotificationRecord = { ...data, id: uid("notif"), createdAt: new Date().toISOString() };
    if (mode === "prisma" && prisma) {
      const created = await prisma.notification.create({ data: rec });
      return {
        ...created,
        severity: created.severity as NotificationRecord["severity"],
        createdAt: created.createdAt.toISOString(),
      };
    }
    const store = await getLocal();
    store.notifications.unshift(rec);
    saveLocal(store);
    return rec;
  },

  async markNotificationRead(userId: string, id?: string): Promise<void> {
    if (mode === "prisma" && prisma) {
      if (id) {
        await prisma.notification.updateMany({ where: { id, userId }, data: { read: true } });
      } else {
        await prisma.notification.updateMany({ where: { userId }, data: { read: true } });
      }
      return;
    }
    const store = await getLocal();
    for (const n of store.notifications) {
      if (n.userId === userId && (!id || n.id === id)) {
        n.read = true;
      }
    }
    saveLocal(store);
  },
};
