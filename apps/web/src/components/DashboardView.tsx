import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Lightbulb,
  Plus,
  PiggyBank,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { formatMoney } from "../lib/api";
import {
  BudgetStatus,
  CashflowPoint,
  CategoryBreakdown,
  InsightItem,
  SummaryReport,
  Transaction,
} from "../types";

interface DashboardViewProps {
  summary: SummaryReport | null;
  cashflow: CashflowPoint[];
  categoryData: CategoryBreakdown[];
  budgets: BudgetStatus[];
  insights: InsightItem[];
  recentTxns: Transaction[];
  onQuickAdd: () => void;
  onNavigate: (tab: string) => void;
}

export function DashboardView({
  summary,
  cashflow,
  categoryData,
  budgets,
  insights,
  recentTxns,
  onQuickAdd,
  onNavigate,
}: DashboardViewProps) {
  const base = summary?.baseCurrency || "INR";

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">Financial Overview</h2>
          <p className="text-sm text-slate-400">
            Real-time cashflow, category burn, and multi-currency analytics in{" "}
            <span className="text-indigo-400 font-medium">{base}</span>
          </p>
        </div>
        <div className="flex gap-2.5">
          <button onClick={() => onNavigate("import")} className="btn-secondary">
            Import CSV / OCR
          </button>
          <button onClick={onQuickAdd} className="btn-primary">
            <Plus className="w-4 h-4" />
            Add Transaction
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Month Income</span>
            <span className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
              <ArrowUpRight className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold text-white">
            {formatMoney(summary?.monthIncome ?? 0, base)}
          </div>
          <div className="mt-1.5 text-xs text-emerald-400">
            Across {summary?.accountCount ?? 0} connected accounts
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Month Spend</span>
            <span className="p-2 rounded-lg bg-rose-500/10 text-rose-400">
              <ArrowDownRight className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold text-white">
            {formatMoney(summary?.monthSpend ?? 0, base)}
          </div>
          <div className="mt-1.5 flex items-center gap-1 text-xs">
            {(summary?.spendDeltaPct ?? 0) <= 0 ? (
              <span className="text-emerald-400 inline-flex items-center gap-1">
                <TrendingDown className="w-3.5 h-3.5" />
                {Math.abs(summary?.spendDeltaPct ?? 0)}% vs last month
              </span>
            ) : (
              <span className="text-amber-400 inline-flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5" />
                +{summary?.spendDeltaPct ?? 0}% vs last month
              </span>
            )}
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Net Cashflow</span>
            <span className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400">
              <PiggyBank className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold text-white">
            {formatMoney(summary?.net ?? 0, base)}
          </div>
          <div className="mt-1.5 text-xs text-indigo-300">
            Savings rate: <span className="font-semibold">{summary?.savingsRate ?? 0}%</span>
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Safe Daily Spend</span>
            <span className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400">
              <ShieldCheck className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold text-white">
            {formatMoney(summary?.safeDailySpend ?? 0, base)}
          </div>
          <div className="mt-1.5 text-xs text-slate-400">
            Based on remaining monthly cap
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-white">6-Month Cashflow Trend</h3>
              <p className="text-xs text-slate-400">Monthly Income vs Expenses ({base})</p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={cashflow}>
                <defs>
                  <linearGradient id="incGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="month" stroke="#64748b" fontSize={12} />
                <YAxis stroke="#64748b" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    borderRadius: "12px",
                    color: "#f8fafc",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="income"
                  name="Income"
                  stroke="#10b981"
                  strokeWidth={2}
                  fill="url(#incGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="expense"
                  name="Expense"
                  stroke="#6366f1"
                  strokeWidth={2}
                  fill="url(#expGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h3 className="text-base font-semibold text-white">Spend by Category</h3>
          <p className="text-xs text-slate-400 mb-3">Current month breakdown</p>
          {categoryData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-slate-500">
              No expense data this month
            </div>
          ) : (
            <>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="amount"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={72}
                      paddingAngle={3}
                    >
                      {categoryData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        borderColor: "#334155",
                        borderRadius: "10px",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 max-h-24 overflow-y-auto pr-1 mt-2">
                {categoryData.slice(0, 5).map((c) => (
                  <div key={c.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-slate-300">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                      {c.name}
                    </span>
                    <span className="font-medium text-white">{formatMoney(c.amount, base)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Budgets & Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-white">Budget Burn Watch</h3>
            <button
              onClick={() => onNavigate("budgets")}
              className="text-xs text-indigo-400 hover:text-indigo-300 font-medium"
            >
              Manage Budgets →
            </button>
          </div>
          <div className="space-y-4">
            {budgets.slice(0, 4).map((b) => {
              const barColor =
                b.status === "exceeded"
                  ? "bg-rose-500"
                  : b.status === "warning"
                    ? "bg-amber-500"
                    : "bg-emerald-500";
              return (
                <div key={b.budget.id}>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-200">{b.categoryName}</span>
                    <span className="text-slate-400">
                      {formatMoney(b.spentBase, base)} / {formatMoney(b.limitBase, base)} ({b.percentUsed}%)
                    </span>
                  </div>
                  <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${barColor} transition-all duration-500`}
                      style={{ width: `${Math.min(100, b.percentUsed)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card p-5">
          <h3 className="text-base font-semibold text-white mb-4">Smart Spend Insights &amp; Nudges</h3>
          <div className="space-y-3">
            {insights.map((ins, i) => (
              <div
                key={i}
                className={`p-3.5 rounded-xl border flex items-start gap-3 ${
                  ins.type === "warning"
                    ? "bg-amber-500/10 border-amber-500/30"
                    : ins.type === "positive"
                      ? "bg-emerald-500/10 border-emerald-500/30"
                      : "bg-indigo-500/10 border-indigo-500/30"
                }`}
              >
                {ins.type === "warning" ? (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <Lightbulb className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="text-xs font-semibold text-white">{ins.title}</div>
                  <div className="text-xs text-slate-300 mt-0.5">{ins.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-white">Recent Transactions</h3>
          <button
            onClick={() => onNavigate("transactions")}
            className="text-xs text-indigo-400 hover:text-indigo-300 font-medium"
          >
            View All Ledger →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-400 border-b border-slate-800">
                <th className="pb-2.5 font-medium">Date</th>
                <th className="pb-2.5 font-medium">Description</th>
                <th className="pb-2.5 font-medium">Category</th>
                <th className="pb-2.5 font-medium">Source</th>
                <th className="pb-2.5 font-medium text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {recentTxns.slice(0, 6).map((t) => (
                <tr key={t.id} className="hover:bg-slate-800/30">
                  <td className="py-3 text-slate-400 whitespace-nowrap">
                    {new Date(t.date).toLocaleDateString()}
                  </td>
                  <td className="py-3 text-slate-100 font-medium">{t.description || t.merchant || "—"}</td>
                  <td className="py-3">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs bg-slate-800 text-slate-300">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: t.category?.color || "#64748b" }}
                      />
                      {t.category?.name || "Uncategorized"}
                    </span>
                  </td>
                  <td className="py-3">
                    <span className="text-xs uppercase tracking-wider text-slate-400">{t.source}</span>
                  </td>
                  <td
                    className={`py-3 text-right font-semibold whitespace-nowrap ${
                      t.type === "INCOME" ? "text-emerald-400" : "text-slate-100"
                    }`}
                  >
                    {t.type === "INCOME" ? "+" : "-"}
                    {formatMoney(t.amount, t.currency)}
                    {t.currency !== base && (
                      <span className="block text-[11px] font-normal text-slate-400">
                        ≈ {formatMoney(t.amountBase, base)}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
