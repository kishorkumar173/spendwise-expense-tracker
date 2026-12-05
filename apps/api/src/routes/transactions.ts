import { Router } from "express";
import { z } from "zod";
import { db } from "../db/store.js";
import { AuthenticatedRequest, requireAuth } from "../middleware/auth.js";
import { convertCurrency } from "../services/fx.js";
import { suggestCategory } from "../services/categorizer.js";
import { checkBudgetAlertsForUser } from "../services/recurring.js";

const router = Router();
router.use(requireAuth);

const createTxnSchema = z.object({
  amount: z.number().positive(),
  currency: z.string().length(3).default("INR"),
  type: z.enum(["EXPENSE", "INCOME"]).default("EXPENSE"),
  date: z.string(),
  description: z.string().max(240).optional(),
  merchant: z.string().max(100).optional(),
  categoryId: z.string().nullable().optional(),
  accountId: z.string().nullable().optional(),
  source: z.enum(["manual", "csv", "ocr", "recurring"]).default("manual"),
  tags: z.array(z.string()).default([]),
});

router.get("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const page = Math.max(1, Number(req.query.page || 1));
    const size = Math.min(100, Math.max(1, Number(req.query.size || 20)));
    const search = String(req.query.search || "").trim().toLowerCase();
    const type = req.query.type ? String(req.query.type).toUpperCase() : "";
    const categoryId = req.query.categoryId ? String(req.query.categoryId) : "";
    const source = req.query.source ? String(req.query.source) : "";
    const currency = req.query.currency ? String(req.query.currency).toUpperCase() : "";
    const dateFrom = req.query.dateFrom ? new Date(String(req.query.dateFrom)) : null;
    const dateTo = req.query.dateTo ? new Date(String(req.query.dateTo)) : null;

    const [txns, categories, accounts] = await Promise.all([
      db.listTransactions(userId),
      db.listCategories(userId),
      db.listAccounts(userId),
    ]);

    const catMap = new Map(categories.map((c) => [c.id, c]));
    const accMap = new Map(accounts.map((a) => [a.id, a]));

    const filtered = txns.filter((t) => {
      if (type && t.type !== type) return false;
      if (categoryId && t.categoryId !== categoryId) return false;
      if (source && t.source !== source) return false;
      if (currency && t.currency !== currency) return false;
      if (dateFrom && new Date(t.date) < dateFrom) return false;
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        if (new Date(t.date) > end) return false;
      }
      if (search) {
        const catName = t.categoryId ? catMap.get(t.categoryId)?.name ?? "" : "";
        const hay = `${t.description || ""} ${t.merchant || ""} ${catName} ${t.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const total = filtered.length;
    const startIdx = (page - 1) * size;
    const items = filtered.slice(startIdx, startIdx + size).map((t) => ({
      ...t,
      category: t.categoryId ? catMap.get(t.categoryId) ?? null : null,
      account: t.accountId ? accMap.get(t.accountId) ?? null : null,
    }));

    return res.json({ items, total, page, size, totalPages: Math.max(1, Math.ceil(total / size)) });
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const body = createTxnSchema.parse(req.body);
    const [user, categories, rules, pastTxns] = await Promise.all([
      db.findUserById(userId),
      db.listCategories(userId),
      db.listCategoryRules(userId),
      db.listTransactions(userId),
    ]);

    const baseCurrency = user?.currency || "INR";
    const upperCur = body.currency.toUpperCase();
    const { amountBase, fxRateUsed } = convertCurrency(body.amount, upperCur, baseCurrency);

    let resolvedCategoryId = body.categoryId ?? null;
    let autoSuggestion = null;
    if (!resolvedCategoryId) {
      autoSuggestion = suggestCategory(
        body.description || "",
        body.merchant,
        body.type,
        categories,
        rules,
        pastTxns
      );
      resolvedCategoryId = autoSuggestion.categoryId;
    }

    const txn = await db.createTransaction({
      userId,
      accountId: body.accountId ?? null,
      amount: body.amount,
      currency: upperCur,
      amountBase,
      fxRateUsed,
      type: body.type,
      description: body.description ?? null,
      merchant: body.merchant ?? null,
      categoryId: resolvedCategoryId,
      date: new Date(body.date).toISOString(),
      source: body.source,
      recurringId: null,
      tags: body.tags,
    });

    if (body.type === "EXPENSE") {
      await checkBudgetAlertsForUser(userId);
    }

    const category = txn.categoryId ? categories.find((c) => c.id === txn.categoryId) ?? null : null;
    return res.status(201).json({ ...txn, category, autoSuggestion });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id", async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const body = createTxnSchema.partial().parse(req.body);
    const user = await db.findUserById(userId);
    const baseCurrency = user?.currency || "INR";

    const existingList = await db.listTransactions(userId);
    const existing = existingList.find((t) => t.id === req.params.id);
    if (!existing) return res.status(404).json({ error: "Transaction not found" });

    const nextAmount = body.amount ?? existing.amount;
    const nextCurrency = (body.currency ?? existing.currency).toUpperCase();
    const { amountBase, fxRateUsed } = convertCurrency(nextAmount, nextCurrency, baseCurrency);

    const updated = await db.updateTransaction(userId, String(req.params.id), {
      ...body,
      currency: nextCurrency,
      amount: nextAmount,
      amountBase,
      fxRateUsed,
      date: body.date ? new Date(body.date).toISOString() : undefined,
    });

    return res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", async (req: AuthenticatedRequest, res, next) => {
  try {
    const ok = await db.deleteTransaction(req.user!.id, String(req.params.id));
    if (!ok) return res.status(404).json({ error: "Transaction not found" });
    return res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
