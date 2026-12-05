import { Router } from "express";
import { z } from "zod";
import { db } from "../db/store.js";
import { AuthenticatedRequest, requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const accounts = await db.listAccounts(req.user!.id);
    return res.json(accounts);
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = z
      .object({
        name: z.string().min(1).max(60),
        type: z.enum(["BANK", "CARD", "CASH", "WALLET"]).default("BANK"),
        currency: z.string().length(3).default("INR"),
        balance: z.number().default(0),
      })
      .parse(req.body);

    const created = await db.createAccount({
      userId: req.user!.id,
      name: body.name,
      type: body.type,
      currency: body.currency.toUpperCase(),
      balance: body.balance,
    });
    return res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", async (req: AuthenticatedRequest, res, next) => {
  try {
    const ok = await db.deleteAccount(req.user!.id, String(req.params.id));
    if (!ok) return res.status(404).json({ error: "Account not found" });
    return res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
