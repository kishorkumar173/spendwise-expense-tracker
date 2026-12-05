import { Router } from "express";
import { z } from "zod";
import { db } from "../db/store.js";
import { AuthenticatedRequest, requireAuth } from "../middleware/auth.js";
import { suggestCategory } from "../services/categorizer.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const categories = await db.listCategories(req.user!.id);
    return res.json(categories);
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = z
      .object({
        name: z.string().min(1).max(40),
        type: z.enum(["EXPENSE", "INCOME"]),
        icon: z.string().optional(),
        color: z.string().optional(),
      })
      .parse(req.body);

    const cat = await db.createCategory({
      userId: req.user!.id,
      name: body.name,
      type: body.type,
      icon: body.icon ?? "tag",
      color: body.color ?? "#6366f1",
    });
    return res.status(201).json(cat);
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", async (req: AuthenticatedRequest, res, next) => {
  try {
    const ok = await db.deleteCategory(req.user!.id, String(req.params.id));
    if (!ok) return res.status(404).json({ error: "Category not found" });
    return res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

router.get("/rules", async (req: AuthenticatedRequest, res, next) => {
  try {
    const [rules, categories] = await Promise.all([
      db.listCategoryRules(req.user!.id),
      db.listCategories(req.user!.id),
    ]);
    const enriched = rules.map((r) => ({
      ...r,
      categoryName: categories.find((c) => c.id === r.categoryId)?.name ?? "Unknown",
    }));
    return res.json(enriched);
  } catch (err) {
    next(err);
  }
});

router.post("/rules", async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = z
      .object({
        keyword: z.string().min(2).max(50),
        categoryId: z.string().min(1),
        priority: z.number().int().min(1).max(100).default(20),
      })
      .parse(req.body);

    const rule = await db.createCategoryRule({
      userId: req.user!.id,
      keyword: body.keyword.toLowerCase().trim(),
      categoryId: body.categoryId,
      priority: body.priority,
    });
    return res.status(201).json(rule);
  } catch (err) {
    next(err);
  }
});

router.delete("/rules/:id", async (req: AuthenticatedRequest, res, next) => {
  try {
    const ok = await db.deleteCategoryRule(req.user!.id, String(req.params.id));
    if (!ok) return res.status(404).json({ error: "Rule not found" });
    return res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

router.post("/suggest", async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = z
      .object({
        description: z.string().default(""),
        merchant: z.string().optional(),
        type: z.enum(["EXPENSE", "INCOME"]).default("EXPENSE"),
      })
      .parse(req.body);

    const [categories, rules, txns] = await Promise.all([
      db.listCategories(req.user!.id),
      db.listCategoryRules(req.user!.id),
      db.listTransactions(req.user!.id),
    ]);

    const suggestion = suggestCategory(body.description, body.merchant, body.type, categories, rules, txns);
    return res.json(suggestion);
  } catch (err) {
    next(err);
  }
});

export default router;
