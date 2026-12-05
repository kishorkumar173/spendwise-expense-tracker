import { Router } from "express";
import { z } from "zod";
import { db } from "../db/store.js";
import { AuthenticatedRequest, requireAuth } from "../middleware/auth.js";
import { processDueRecurringRules } from "../services/recurring.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const [rules, categories] = await Promise.all([
      db.listRecurring(req.user!.id),
      db.listCategories(req.user!.id),
    ]);
    const enriched = rules.map((r) => ({
      ...r,
      categoryName: r.categoryId ? categories.find((c) => c.id === r.categoryId)?.name ?? null : null,
    }));
    return res.json(enriched);
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = z
      .object({
        pattern: z.string().min(3).default("monthly:1"),
        amount: z.number().positive(),
        currency: z.string().length(3).default("INR"),
        type: z.enum(["EXPENSE", "INCOME"]).default("EXPENSE"),
        categoryId: z.string().nullable().optional(),
        accountId: z.string().nullable().optional(),
        description: z.string().min(1).max(160),
        nextRun: z.string().optional(),
        active: z.boolean().default(true),
      })
      .parse(req.body);

    const created = await db.createRecurring({
      userId: req.user!.id,
      pattern: body.pattern,
      amount: body.amount,
      currency: body.currency.toUpperCase(),
      type: body.type,
      categoryId: body.categoryId ?? null,
      accountId: body.accountId ?? null,
      description: body.description,
      nextRun: body.nextRun ? new Date(body.nextRun).toISOString() : new Date().toISOString(),
      lastRun: null,
      active: body.active,
    });
    return res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.patch("/:id", async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = z
      .object({
        active: z.boolean().optional(),
        amount: z.number().positive().optional(),
        pattern: z.string().optional(),
        description: z.string().optional(),
        nextRun: z.string().optional(),
      })
      .parse(req.body);

    const updated = await db.updateRecurring(req.user!.id, String(req.params.id), body);
    if (!updated) return res.status(404).json({ error: "Recurring rule not found" });
    return res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.post("/run-due", async (req: AuthenticatedRequest, res, next) => {
  try {
    const processed = await processDueRecurringRules(req.user!.id);
    return res.json({ processed });
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", async (req: AuthenticatedRequest, res, next) => {
  try {
    const ok = await db.deleteRecurring(req.user!.id, String(req.params.id));
    if (!ok) return res.status(404).json({ error: "Recurring rule not found" });
    return res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
