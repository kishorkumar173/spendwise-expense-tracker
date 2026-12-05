import { Router } from "express";
import { z } from "zod";
import { db } from "../db/store.js";
import { AuthenticatedRequest, requireAuth } from "../middleware/auth.js";
import { computeBudgetStatuses } from "../services/recurring.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const statuses = await computeBudgetStatuses(req.user!.id);
    return res.json(statuses);
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = z
      .object({
        categoryId: z.string().nullable().optional(),
        period: z.enum(["monthly", "weekly"]).default("monthly"),
        amount: z.number().positive(),
        currency: z.string().length(3).default("INR"),
        alertThreshold: z.number().int().min(10).max(100).default(80),
        startOn: z.string().optional(),
      })
      .parse(req.body);

    const created = await db.createBudget({
      userId: req.user!.id,
      categoryId: body.categoryId ?? null,
      period: body.period,
      amount: body.amount,
      currency: body.currency.toUpperCase(),
      alertThreshold: body.alertThreshold,
      startOn: body.startOn ? new Date(body.startOn).toISOString() : new Date().toISOString(),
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
        amount: z.number().positive().optional(),
        period: z.enum(["monthly", "weekly"]).optional(),
        alertThreshold: z.number().int().min(10).max(100).optional(),
        categoryId: z.string().nullable().optional(),
      })
      .parse(req.body);

    const updated = await db.updateBudget(req.user!.id, String(req.params.id), body);
    if (!updated) return res.status(404).json({ error: "Budget not found" });
    return res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", async (req: AuthenticatedRequest, res, next) => {
  try {
    const ok = await db.deleteBudget(req.user!.id, String(req.params.id));
    if (!ok) return res.status(404).json({ error: "Budget not found" });
    return res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
