import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import {
  convertCurrency,
  getRatesForBase,
  getSupportedCurrencies,
  getUsdRates,
  resetDefaultRates,
  setCustomRates,
} from "../services/fx.js";

const router = Router();
router.use(requireAuth);

router.get("/rates", (req, res) => {
  const base = String(req.query.base || "INR").toUpperCase();
  return res.json({
    base,
    supported: getSupportedCurrencies(),
    ratesToBase: getRatesForBase(base),
    usdRates: getUsdRates(),
  });
});

router.put("/rates", (req, res, next) => {
  try {
    const body = z.record(z.string(), z.number().positive()).parse(req.body);
    const updated = setCustomRates(body);
    return res.json({ usdRates: updated });
  } catch (err) {
    next(err);
  }
});

router.post("/rates/reset", (_req, res) => {
  return res.json({ usdRates: resetDefaultRates() });
});

router.post("/convert", (req, res, next) => {
  try {
    const body = z
      .object({
        amount: z.number().nonnegative(),
        from: z.string().length(3),
        to: z.string().length(3),
      })
      .parse(req.body);

    const { amountBase, fxRateUsed } = convertCurrency(body.amount, body.from, body.to);
    return res.json({
      amount: body.amount,
      from: body.from.toUpperCase(),
      to: body.to.toUpperCase(),
      converted: amountBase,
      rate: fxRateUsed,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
