import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { db } from "../db/store.js";
import { AuthenticatedRequest, JWT_SECRET, requireAuth } from "../middleware/auth.js";
import { convertCurrency } from "../services/fx.js";

const router = Router();

const registerSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  name: z.string().trim().max(80).optional().transform((v) => (v && v.length > 0 ? v : undefined)),
  currency: z.string().trim().length(3).default("INR"),
});

const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

function sanitizeUser(u: { id: string; email: string; name: string | null; currency: string; createdAt: string }) {
  return { id: u.id, email: u.email, name: u.name, currency: u.currency, createdAt: u.createdAt };
}

router.post("/register", async (req, res, next) => {
  try {
    const body = registerSchema.parse(req.body);
    const existing = await db.findUserByEmail(body.email);
    if (existing) {
      return res.status(409).json({ error: "An account with this email already exists" });
    }
    const passwordHash = await bcrypt.hash(body.password, 10);
    const user = await db.createUserWithDefaults({
      email: body.email,
      password: passwordHash,
      name: body.name ?? body.email.split("@")[0],
      currency: body.currency.toUpperCase(),
    });
    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: "7d" });
    return res.status(201).json({ token, user: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    const user = await db.findUserByEmail(body.email);
    if (!user || !(await bcrypt.compare(body.password, user.password))) {
      return res.status(401).json({ error: "Invalid email or password" });
    }
    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: "7d" });
    return res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
});

router.get("/me", requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) return res.status(404).json({ error: "User not found" });
    return res.json({ user: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
});

router.patch("/profile", requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = z
      .object({
        name: z.string().min(1).max(80).optional(),
        currency: z.string().length(3).optional(),
      })
      .parse(req.body);

    const updated = await db.updateUser(req.user!.id, {
      name: body.name,
      currency: body.currency?.toUpperCase(),
    });
    if (!updated) return res.status(404).json({ error: "User not found" });

    // Recompute base amounts when base currency changes
    if (body.currency) {
      const txns = await db.listTransactions(req.user!.id);
      const newBase = updated.currency;
      for (const t of txns) {
        const { amountBase, fxRateUsed } = convertCurrency(t.amount, t.currency, newBase);
        await db.updateTransaction(req.user!.id, t.id, { amountBase, fxRateUsed });
      }
    }

    return res.json({ user: sanitizeUser(updated) });
  } catch (err) {
    next(err);
  }
});

export default router;
