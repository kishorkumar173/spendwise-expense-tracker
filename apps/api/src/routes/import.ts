import { Readable } from "stream";
import { Router } from "express";
import multer from "multer";
import csvParser from "csv-parser";
import { db } from "../db/store.js";
import { AuthenticatedRequest, requireAuth } from "../middleware/auth.js";
import { convertCurrency } from "../services/fx.js";
import { suggestCategory } from "../services/categorizer.js";
import { extractReceiptFromUpload } from "../services/ocr.js";
import { checkBudgetAlertsForUser } from "../services/recurring.js";

const router = Router();
router.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

function parseCsvBuffer(buffer: Buffer): Promise<Array<Record<string, string>>> {
  return new Promise((resolve, reject) => {
    const rows: Array<Record<string, string>> = [];
    Readable.from(buffer)
      .pipe(csvParser())
      .on("data", (row) => rows.push(row))
      .on("end", () => resolve(rows))
      .on("error", reject);
  });
}

function normalizeCsvRow(
  row: Record<string, string>,
  mapping?: { dateCol?: string; descCol?: string; amountCol?: string; currencyCol?: string; typeCol?: string }
) {
  const keys = Object.keys(row);
  const pick = (explicit: string | undefined, candidates: string[]) => {
    if (explicit && row[explicit] !== undefined) return row[explicit];
    const found = keys.find((k) => candidates.includes(k.trim().toLowerCase()));
    return found ? row[found] : "";
  };

  const rawDate = pick(mapping?.dateCol, ["date", "txn date", "transaction date", "posted"]);
  const rawDesc = pick(mapping?.descCol, ["description", "memo", "narration", "details", "merchant"]);
  const rawAmount = pick(mapping?.amountCol, ["amount", "amt", "value", "debit/credit"]);
  const rawCurrency = pick(mapping?.currencyCol, ["currency", "curr", "ccy"]);
  const rawType = pick(mapping?.typeCol, ["type", "txn_type", "dr/cr"]);

  const parsedNum = Number(String(rawAmount).replace(/[^0-9.-]/g, ""));
  const absAmount = Math.abs(Number.isFinite(parsedNum) ? parsedNum : 0);

  let type: "EXPENSE" | "INCOME" = "EXPENSE";
  if (rawType) {
    const upper = rawType.trim().toUpperCase();
    if (upper === "INCOME" || upper === "CR" || upper === "CREDIT") type = "INCOME";
  } else if (parsedNum > 0 && /salary|credit|refund|dividend|deposit/i.test(rawDesc)) {
    type = "INCOME";
  } else if (parsedNum < 0) {
    type = "EXPENSE";
  }

  const parsedDate = rawDate && !Number.isNaN(Date.parse(rawDate))
    ? new Date(rawDate).toISOString()
    : new Date().toISOString();

  return {
    date: parsedDate,
    description: rawDesc.trim() || "Imported Transaction",
    amount: absAmount,
    currency: (rawCurrency || "INR").trim().toUpperCase().slice(0, 3) || "INR",
    type,
  };
}

router.post("/csv/preview", upload.single("file"), async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: "CSV file is required" });
    const rows = await parseCsvBuffer(req.file.buffer);
    const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
    const sample = rows.slice(0, 5).map((r) => normalizeCsvRow(r));
    return res.json({ headers, totalRows: rows.length, sample });
  } catch (err) {
    next(err);
  }
});

router.post("/csv", upload.single("file"), async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    let rows: Array<Record<string, string>> = [];

    if (req.file) {
      rows = await parseCsvBuffer(req.file.buffer);
    } else if (typeof req.body?.csvText === "string") {
      rows = await parseCsvBuffer(Buffer.from(req.body.csvText, "utf8"));
    } else {
      return res.status(400).json({ error: "Provide a CSV file or csvText" });
    }

    const mapping = req.body?.mapping
      ? typeof req.body.mapping === "string"
        ? JSON.parse(req.body.mapping)
        : req.body.mapping
      : undefined;

    const [user, categories, rules, pastTxns] = await Promise.all([
      db.findUserById(userId),
      db.listCategories(userId),
      db.listCategoryRules(userId),
      db.listTransactions(userId),
    ]);

    const baseCurrency = user?.currency || "INR";
    const existingKeys = new Set(
      pastTxns.map((t) => `${t.date.slice(0, 10)}|${t.amount}|${(t.description || "").toLowerCase()}`)
    );

    let imported = 0;
    let skippedDuplicates = 0;
    const createdItems = [];

    for (const raw of rows) {
      const norm = normalizeCsvRow(raw, mapping);
      if (norm.amount <= 0) continue;

      const dedupeKey = `${norm.date.slice(0, 10)}|${norm.amount}|${norm.description.toLowerCase()}`;
      if (existingKeys.has(dedupeKey)) {
        skippedDuplicates += 1;
        continue;
      }
      existingKeys.add(dedupeKey);

      const { amountBase, fxRateUsed } = convertCurrency(norm.amount, norm.currency, baseCurrency);
      const suggestion = suggestCategory(
        norm.description,
        null,
        norm.type,
        categories,
        rules,
        pastTxns
      );

      const created = await db.createTransaction({
        userId,
        accountId: null,
        amount: norm.amount,
        currency: norm.currency,
        amountBase,
        fxRateUsed,
        type: norm.type,
        description: norm.description,
        merchant: norm.description.split(/[-–|]/)[0].trim() || null,
        categoryId: suggestion.categoryId,
        date: norm.date,
        source: "csv",
        recurringId: null,
        tags: ["csv-import"],
      });
      createdItems.push(created);
      imported += 1;
    }

    if (imported > 0) {
      await checkBudgetAlertsForUser(userId);
    }

    return res.json({ imported, skippedDuplicates, items: createdItems });
  } catch (err) {
    next(err);
  }
});

router.post("/ocr", upload.single("image"), async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const presetOrText = typeof req.body?.rawText === "string"
      ? req.body.rawText
      : typeof req.body?.preset === "string"
        ? req.body.preset
        : undefined;

    const result = extractReceiptFromUpload(
      req.file?.buffer,
      req.file?.originalname || "receipt.jpg",
      req.file?.mimetype || "image/jpeg",
      presetOrText
    );

    const [categories, rules, txns] = await Promise.all([
      db.listCategories(userId),
      db.listCategoryRules(userId),
      db.listTransactions(userId),
    ]);

    const suggestion = suggestCategory(result.merchant, result.merchant, "EXPENSE", categories, rules, txns);

    return res.json({
      ...result,
      suggestedCategory: suggestion,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
