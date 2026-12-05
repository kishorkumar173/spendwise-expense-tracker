import { Router } from "express";
import { db } from "../db/store.js";
import { AuthenticatedRequest, requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const items = await db.listNotifications(req.user!.id);
    return res.json(items);
  } catch (err) {
    next(err);
  }
});

router.patch("/:id/read", async (req: AuthenticatedRequest, res, next) => {
  try {
    await db.markNotificationRead(req.user!.id, String(req.params.id));
    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post("/read-all", async (req: AuthenticatedRequest, res, next) => {
  try {
    await db.markNotificationRead(req.user!.id);
    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
