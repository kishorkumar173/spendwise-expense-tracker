import { useState } from "react";
import { CheckCircle2, FileSpreadsheet, ScanText, Sparkles, Upload } from "lucide-react";
import { apiFetch, formatMoney } from "../lib/api";
import { Category } from "../types";

interface ImportViewProps {
  token: string;
  categories: Category[];
  onImported: () => void;
}

const SAMPLE_CSV = `date,description,amount,currency,type
2026-12-01,Uber Airport Express,-485,INR,EXPENSE
2026-12-02,Swiggy Instamart Groceries,-920,INR,EXPENSE
2026-12-03,AWS Cloud Hosting,-14.50,USD,EXPENSE
2026-12-04,Freelance Design Bonus,12500,INR,INCOME`;

export function ImportView({ token, categories, onImported }: ImportViewProps) {
  const [tab, setTab] = useState<"csv" | "ocr">("csv");
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [csvResult, setCsvResult] = useState<{ imported: number; skippedDuplicates: number } | null>(null);
  const [csvFile, setCsvFile] = useState<File | null>(null);

  const [ocrPreset, setOcrPreset] = useState<"cafe" | "grocery" | "saas">("cafe");
  const [ocrFile, setOcrFile] = useState<File | null>(null);
  const [ocrResult, setOcrResult] = useState<{
    merchant: string;
    date: string;
    currency: string;
    subtotal: number;
    tax: number;
    total: number;
    lines: string[];
    items: Array<{ item: string; amount: number }>;
    confidence: number;
    suggestedCategory: { categoryId: string | null; categoryName: string | null; reason: string };
  } | null>(null);
  const [ocrSaved, setOcrSaved] = useState(false);
  const [loading, setLoading] = useState(false);

  async function importCsv() {
    setLoading(true);
    setCsvResult(null);
    try {
      let res: { imported: number; skippedDuplicates: number };
      if (csvFile) {
        const fd = new FormData();
        fd.append("file", csvFile);
        res = await apiFetch("/import/csv", token, { method: "POST", body: fd });
      } else {
        res = await apiFetch("/import/csv", token, {
          method: "POST",
          body: JSON.stringify({ csvText }),
        });
      }
      setCsvResult(res);
      onImported();
    } finally {
      setLoading(false);
    }
  }

  async function runOcr(presetOverride?: "cafe" | "grocery" | "saas") {
    setLoading(true);
    setOcrSaved(false);
    try {
      const fd = new FormData();
      if (ocrFile && !presetOverride) {
        fd.append("image", ocrFile);
      } else {
        fd.append("preset", presetOverride || ocrPreset);
      }
      const res = await apiFetch<typeof ocrResult>("/import/ocr", token, {
        method: "POST",
        body: fd,
      });
      setOcrResult(res);
    } finally {
      setLoading(false);
    }
  }

  async function saveOcrTransaction() {
    if (!ocrResult) return;
    setLoading(true);
    try {
      const fallbackCat = categories.find(
        (c) => c.name.toLowerCase() === ocrResult.suggestedCategory.categoryName?.toLowerCase()
      );
      await apiFetch("/transactions", token, {
        method: "POST",
        body: JSON.stringify({
          amount: ocrResult.total,
          currency: ocrResult.currency,
          type: "EXPENSE",
          date: ocrResult.date,
          description: `${ocrResult.merchant} (Receipt OCR)`,
          merchant: ocrResult.merchant,
          categoryId: ocrResult.suggestedCategory.categoryId || fallbackCat?.id || null,
          source: "ocr",
          tags: ["receipt-ocr"],
        }),
      });
      setOcrSaved(true);
      onImported();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">Smart Import Center</h2>
        <p className="text-sm text-slate-400">
          Bulk ingest bank CSV statements with deduplication or scan receipts via OCR
        </p>
      </div>

      <div className="inline-flex p-1 bg-slate-900 rounded-xl border border-slate-800">
        <button
          onClick={() => setTab("csv")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${
            tab === "csv" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          Bank CSV Import
        </button>
        <button
          onClick={() => setTab("ocr")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${
            tab === "ocr" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"
          }`}
        >
          <ScanText className="w-4 h-4" />
          Receipt OCR Scanner
        </button>
      </div>

      {tab === "csv" ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="card p-5 space-y-4">
            <h3 className="text-base font-semibold text-white">Upload or Paste Bank CSV</h3>
            <label className="block border-2 border-dashed border-slate-700 hover:border-indigo-500 rounded-xl p-6 text-center cursor-pointer transition">
              <Upload className="w-7 h-7 text-indigo-400 mx-auto mb-2" />
              <div className="text-sm font-medium text-slate-200">
                {csvFile ? csvFile.name : "Click to select a .csv bank statement"}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Supports Date, Description/Memo, Amount, Currency, Type columns
              </div>
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
              />
            </label>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-xs font-medium text-slate-400">Or edit/paste CSV directly</label>
                <button
                  type="button"
                  onClick={() => {
                    setCsvFile(null);
                    setCsvText(SAMPLE_CSV);
                  }}
                  className="text-xs text-indigo-400 hover:underline"
                >
                  Load Sample Bank CSV
                </button>
              </div>
              <textarea
                rows={6}
                className="input-field font-mono text-xs"
                value={csvText}
                onChange={(e) => {
                  setCsvFile(null);
                  setCsvText(e.target.value);
                }}
              />
            </div>

            <button onClick={importCsv} disabled={loading} className="btn-primary w-full">
              {loading ? "Importing & Auto-Categorizing..." : "Import & Auto-Categorize CSV"}
            </button>

            {csvResult && (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>
                  Imported <strong>{csvResult.imported}</strong> transactions (skipped{" "}
                  {csvResult.skippedDuplicates} duplicates).
                </span>
              </div>
            )}
          </div>

          <div className="card p-5 space-y-3">
            <h3 className="text-base font-semibold text-white">How Smart CSV Ingestion Works</h3>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li className="p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                <strong className="text-white block text-xs uppercase tracking-wider mb-1">
                  1. Column Normalization
                </strong>
                Maps common bank headers like <code className="text-indigo-300">Memo</code>,{" "}
                <code className="text-indigo-300">Narration</code>,{" "}
                <code className="text-indigo-300">Txn Date</code>, and{" "}
                <code className="text-indigo-300">DR/CR</code> automatically.
              </li>
              <li className="p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                <strong className="text-white block text-xs uppercase tracking-wider mb-1">
                  2. Duplicate Protection
                </strong>
                Checks date + amount + description fingerprints so re-uploading a statement never
                double-counts expenses.
              </li>
              <li className="p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                <strong className="text-white block text-xs uppercase tracking-wider mb-1">
                  3. Auto-Categorization &amp; Multi-Currency FX
                </strong>
                Assigns categories via custom rules + merchant matching and converts foreign rows to
                your base currency.
              </li>
            </ul>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="card p-5 space-y-4">
            <h3 className="text-base font-semibold text-white">Scan Receipt Image or Sample</h3>
            <label className="block border-2 border-dashed border-slate-700 hover:border-indigo-500 rounded-xl p-6 text-center cursor-pointer transition">
              <ScanText className="w-7 h-7 text-emerald-400 mx-auto mb-2" />
              <div className="text-sm font-medium text-slate-200">
                {ocrFile ? ocrFile.name : "Upload receipt image (.jpg, .png) or .txt"}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Extracts merchant, line items, GST/tax, currency &amp; total
              </div>
              <input
                type="file"
                accept="image/*,.txt"
                className="hidden"
                onChange={(e) => setOcrFile(e.target.files?.[0] || null)}
              />
            </label>

            <div>
              <div className="text-xs font-medium text-slate-400 mb-2">
                Or test instantly with realistic receipt presets:
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "cafe", label: "Blue Tokai Cafe" },
                    { id: "grocery", label: "Zepto Groceries" },
                    { id: "saas", label: "GitHub Pro (USD)" },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setOcrFile(null);
                      setOcrPreset(p.id);
                      runOcr(p.id);
                    }}
                    className={`py-2 px-3 rounded-xl text-xs font-medium border transition ${
                      ocrPreset === p.id
                        ? "bg-indigo-600/20 border-indigo-500 text-indigo-200"
                        : "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <button onClick={() => runOcr()} disabled={loading} className="btn-primary w-full">
              <Sparkles className="w-4 h-4" />
              Extract Receipt Fields
            </button>
          </div>

          <div className="card p-5 space-y-4">
            <h3 className="text-base font-semibold text-white">Extracted OCR Output</h3>
            {!ocrResult ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Upload a receipt or click a sample preset to inspect parsed line items.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="text-base font-bold text-white">{ocrResult.merchant}</div>
                      <div className="text-xs text-slate-400">Date: {ocrResult.date}</div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs bg-emerald-500/15 text-emerald-300">
                      {(ocrResult.confidence * 100).toFixed(0)}% confidence
                    </span>
                  </div>
                  <div className="border-t border-slate-800 pt-2 space-y-1">
                    {ocrResult.items.map((it, idx) => (
                      <div key={idx} className="flex justify-between text-xs text-slate-300">
                        <span>{it.item}</span>
                        <span>{formatMoney(it.amount, ocrResult.currency)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between text-xs text-slate-400 pt-1">
                      <span>Tax / GST</span>
                      <span>{formatMoney(ocrResult.tax, ocrResult.currency)}</span>
                    </div>
                    <div className="flex justify-between text-sm font-bold text-white border-t border-slate-800 pt-2">
                      <span>Total</span>
                      <span>{formatMoney(ocrResult.total, ocrResult.currency)}</span>
                    </div>
                  </div>
                </div>

                {ocrResult.suggestedCategory.categoryName && (
                  <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-indigo-200 text-xs">
                    Auto-categorized as{" "}
                    <strong>{ocrResult.suggestedCategory.categoryName}</strong> (
                    {ocrResult.suggestedCategory.reason})
                  </div>
                )}

                {ocrSaved ? (
                  <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-sm flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" />
                    Saved to your Transactions Ledger!
                  </div>
                ) : (
                  <button onClick={saveOcrTransaction} disabled={loading} className="btn-primary w-full">
                    Confirm &amp; Save Expense
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
