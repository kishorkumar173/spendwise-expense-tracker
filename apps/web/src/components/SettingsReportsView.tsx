import { useEffect, useState } from "react";
import { ArrowLeftRight, Globe, Plus, Sparkles, Trash2 } from "lucide-react";
import { apiFetch, formatMoney } from "../lib/api";
import { Category, User } from "../types";

interface SettingsReportsViewProps {
  token: string;
  user: User;
  categories: Category[];
  onUserUpdated: (u: User) => void;
}

export function SettingsReportsView({
  token,
  user,
  categories,
  onUserUpdated,
}: SettingsReportsViewProps) {
  const [ratesToBase, setRatesToBase] = useState<Record<string, number>>({});
  const [convAmount, setConvAmount] = useState("100");
  const [convFrom, setConvFrom] = useState("USD");
  const [convTo, setConvTo] = useState(user.currency);
  const [convOutput, setConvOutput] = useState<number | null>(null);

  const [rules, setRules] = useState<
    Array<{ id: string; keyword: string; categoryName: string; priority: number }>
  >([]);
  const [keyword, setKeyword] = useState("");
  const [ruleCategoryId, setRuleCategoryId] = useState(categories[0]?.id || "");
  const [baseCurrency, setBaseCurrency] = useState(user.currency);
  const [savedMsg, setSavedMsg] = useState("");

  async function loadFxAndRules() {
    const [fx, rList] = await Promise.all([
      apiFetch<{ ratesToBase: Record<string, number> }>(`/fx/rates?base=${user.currency}`, token),
      apiFetch<typeof rules>("/categories/rules", token),
    ]);
    setRatesToBase(fx.ratesToBase);
    setRules(rList);
  }

  useEffect(() => {
    loadFxAndRules();
  }, [user.currency]);

  async function convert() {
    const res = await apiFetch<{ converted: number }>("/fx/convert", token, {
      method: "POST",
      body: JSON.stringify({ amount: Number(convAmount), from: convFrom, to: convTo }),
    });
    setConvOutput(res.converted);
  }

  async function updateBaseCurrency() {
    const res = await apiFetch<{ user: User }>("/auth/profile", token, {
      method: "PATCH",
      body: JSON.stringify({ currency: baseCurrency }),
    });
    onUserUpdated(res.user);
    setSavedMsg(`Base currency updated to ${res.user.currency} and transactions converted.`);
  }

  async function addRule(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch("/categories/rules", token, {
      method: "POST",
      body: JSON.stringify({ keyword, categoryId: ruleCategoryId, priority: 25 }),
    });
    setKeyword("");
    loadFxAndRules();
  }

  async function deleteRule(id: string) {
    await apiFetch(`/categories/rules/${id}`, token, { method: "DELETE" });
    loadFxAndRules();
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">Multi-Currency FX &amp; Smart Rules</h2>
        <p className="text-sm text-slate-400">
          Switch base reporting currency, convert FX rates, and train custom auto-categorization rules
        </p>
      </div>

      {savedMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs">
          {savedMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Base Currency & FX Converter */}
        <div className="card p-5 space-y-5">
          <div className="flex items-center gap-2">
            <Globe className="w-5 h-5 text-indigo-400" />
            <h3 className="text-base font-semibold text-white">Base Currency &amp; FX Desk</h3>
          </div>

          <div className="flex gap-2">
            <select
              className="input-field"
              value={baseCurrency}
              onChange={(e) => setBaseCurrency(e.target.value)}
            >
              {["INR", "USD", "EUR", "GBP", "AED", "SGD", "JPY"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <button onClick={updateBaseCurrency} className="btn-primary whitespace-nowrap">
              Update Base Currency
            </button>
          </div>

          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
            <div className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-400" />
              Instant Currency Converter
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                className="input-field"
                value={convAmount}
                onChange={(e) => setConvAmount(e.target.value)}
              />
              <select
                className="input-field"
                value={convFrom}
                onChange={(e) => setConvFrom(e.target.value)}
              >
                {Object.keys(ratesToBase).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <select
                className="input-field"
                value={convTo}
                onChange={(e) => setConvTo(e.target.value)}
              >
                {Object.keys(ratesToBase).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <button onClick={convert} className="btn-secondary w-full">
              Convert
            </button>
            {convOutput !== null && (
              <div className="text-center text-base font-bold text-emerald-400">
                {convAmount} {convFrom} = {formatMoney(convOutput, convTo)}
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {Object.entries(ratesToBase).map(([code, rate]) => (
              <div key={code} className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 text-xs">
                <div className="text-slate-400">1 {code}</div>
                <div className="font-semibold text-white">
                  {rate} {user.currency}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Custom Auto-Categorization Rules */}
        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-emerald-400" />
            <h3 className="text-base font-semibold text-white">Custom Auto-Categorization Rules</h3>
          </div>
          <p className="text-xs text-slate-400">
            Teach SpendWise merchant keywords that override built-in classification rules.
          </p>

          <form onSubmit={addRule} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              className="input-field"
              placeholder='Keyword (e.g. "starbucks")'
              required
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
            <select
              className="input-field"
              value={ruleCategoryId}
              onChange={(e) => setRuleCategoryId(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.type})
                </option>
              ))}
            </select>
            <button type="submit" className="btn-primary">
              <Plus className="w-4 h-4" /> Add Rule
            </button>
          </form>

          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {rules.map((r) => (
              <div
                key={r.id}
                className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-sm"
              >
                <div>
                  <span className="text-slate-400">If description contains </span>
                  <code className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-xs">
                    {r.keyword}
                  </code>
                  <span className="text-slate-400"> → </span>
                  <strong className="text-white">{r.categoryName}</strong>
                </div>
                <button
                  onClick={() => deleteRule(r.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
