import { useState } from "react";
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from "lucide-react";
import { apiFetch, formatMoney } from "../lib/api";
import { BudgetStatus, Category } from "../types";

interface BudgetsViewProps {
  token: string;
  baseCurrency: string;
  budgets: BudgetStatus[];
  categories: Category[];
  onChanged: () => void;
}

export function BudgetsView({
  token,
  baseCurrency,
  budgets,
  categories,
  onChanged,
}: BudgetsViewProps) {
  const [categoryId, setCategoryId] = useState("");
  const [period, setPeriod] = useState<"monthly" | "weekly">("monthly");
  const [amount, setAmount] = useState("");
  const [alertThreshold, setAlertThreshold] = useState("80");
  const [saving, setSaving] = useState(false);

  async function createBudget(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/budgets", token, {
        method: "POST",
        body: JSON.stringify({
          categoryId: categoryId || null,
          period,
          amount: Number(amount),
          currency: baseCurrency,
          alertThreshold: Number(alertThreshold),
        }),
      });
      setAmount("");
      setCategoryId("");
      onChanged();
    } finally {
      setSaving(false);
    }
  }

  async function removeBudget(id: string) {
    await apiFetch(`/budgets/${id}`, token, { method: "DELETE" });
    onChanged();
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">Budgets &amp; Burn Alerts</h2>
        <p className="text-sm text-slate-400">
          Track spending caps with automated 80%+ burn velocity warnings
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="card p-5">
          <h3 className="text-base font-semibold text-white mb-4">Create Budget Cap</h3>
          <form onSubmit={createBudget} className="space-y-3.5">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Category</label>
              <select
                className="input-field"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="">Overall Spend Cap (All Categories)</option>
                {categories
                  .filter((c) => c.type === "EXPENSE")
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Period</label>
                <select
                  className="input-field"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value as "monthly" | "weekly")}
                >
                  <option value="monthly">Monthly</option>
                  <option value="weekly">Weekly</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Alert at (%)</label>
                <input
                  type="number"
                  min={10}
                  max={100}
                  className="input-field"
                  value={alertThreshold}
                  onChange={(e) => setAlertThreshold(e.target.value)}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Limit ({baseCurrency})
              </label>
              <input
                type="number"
                min={1}
                step="0.01"
                required
                className="input-field"
                placeholder="5000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <button type="submit" disabled={saving} className="btn-primary w-full">
              <Plus className="w-4 h-4" />
              Add Budget
            </button>
          </form>
        </div>

        <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
          {budgets.map((b) => {
            const bar =
              b.status === "exceeded"
                ? "bg-rose-500"
                : b.status === "warning"
                  ? "bg-amber-500"
                  : "bg-emerald-500";
            return (
              <div key={b.budget.id} className="card p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-slate-400">
                        {b.budget.period}
                      </span>
                      <h4 className="text-base font-bold text-white">{b.categoryName}</h4>
                    </div>
                    <button
                      onClick={() => removeBudget(b.budget.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="mt-4 flex items-baseline justify-between">
                    <span className="text-xl font-bold text-white">
                      {formatMoney(b.spentBase, baseCurrency)}
                    </span>
                    <span className="text-xs text-slate-400">
                      of {formatMoney(b.limitBase, baseCurrency)}
                    </span>
                  </div>

                  <div className="mt-2 h-2.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${bar} transition-all duration-500`}
                      style={{ width: `${Math.min(100, b.percentUsed)}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-800/80">
                  {b.status === "healthy" ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {formatMoney(b.remainingBase, baseCurrency)} left
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-amber-300">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Projected: {formatMoney(b.projectedBase, baseCurrency)}
                    </span>
                  )}
                  <span className="font-semibold text-slate-300">{b.percentUsed}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
