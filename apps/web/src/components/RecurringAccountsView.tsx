import { useState } from "react";
import { CreditCard, Pause, Play, Plus, RefreshCw, Trash2, Zap } from "lucide-react";
import { apiFetch, formatMoney } from "../lib/api";
import { Account, Category, RecurringRule } from "../types";

interface RecurringAccountsViewProps {
  token: string;
  baseCurrency: string;
  recurring: RecurringRule[];
  accounts: Account[];
  categories: Category[];
  onChanged: () => void;
}

export function RecurringAccountsView({
  token,
  baseCurrency,
  recurring,
  accounts,
  categories,
  onChanged,
}: RecurringAccountsViewProps) {
  const [desc, setDesc] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState(baseCurrency);
  const [pattern, setPattern] = useState("monthly:1");
  const [type, setType] = useState<"EXPENSE" | "INCOME">("EXPENSE");
  const [categoryId, setCategoryId] = useState("");
  const [runMsg, setRunMsg] = useState("");

  const [accName, setAccName] = useState("");
  const [accType, setAccType] = useState<"BANK" | "CARD" | "CASH" | "WALLET">("BANK");
  const [accBalance, setAccBalance] = useState("");

  async function addRecurring(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch("/recurring", token, {
      method: "POST",
      body: JSON.stringify({
        description: desc,
        amount: Number(amount),
        currency,
        pattern,
        type,
        categoryId: categoryId || null,
      }),
    });
    setDesc("");
    setAmount("");
    onChanged();
  }

  async function toggleRule(r: RecurringRule) {
    await apiFetch(`/recurring/${r.id}`, token, {
      method: "PATCH",
      body: JSON.stringify({ active: !r.active }),
    });
    onChanged();
  }

  async function runDueNow() {
    const res = await apiFetch<{ processed: number }>("/recurring/run-due", token, {
      method: "POST",
    });
    setRunMsg(
      res.processed > 0
        ? `Executed ${res.processed} due recurring transaction(s) and updated nextRun.`
        : "No recurring rules are currently due."
    );
    onChanged();
  }

  async function deleteRule(id: string) {
    await apiFetch(`/recurring/${id}`, token, { method: "DELETE" });
    onChanged();
  }

  async function addAccount(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch("/accounts", token, {
      method: "POST",
      body: JSON.stringify({
        name: accName,
        type: accType,
        currency: baseCurrency,
        balance: Number(accBalance || 0),
      }),
    });
    setAccName("");
    setAccBalance("");
    onChanged();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-white">Recurring Automation &amp; Accounts</h2>
          <p className="text-sm text-slate-400">
            Daily cron worker automates subscriptions, rent, and salary entries
          </p>
        </div>
        <button onClick={runDueNow} className="btn-primary">
          <Zap className="w-4 h-4" />
          Run Due Rules Now
        </button>
      </div>

      {runMsg && (
        <div className="p-3 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-200 text-xs flex items-center justify-between">
          <span>{runMsg}</span>
          <button onClick={() => setRunMsg("")} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Accounts Strip */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {accounts.map((a) => (
          <div key={a.id} className="card p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="uppercase tracking-wider">{a.type}</span>
              <CreditCard className="w-4 h-4 text-indigo-400" />
            </div>
            <div className="mt-2 font-semibold text-white">{a.name}</div>
            <div className="mt-1 text-lg font-bold text-emerald-400">
              {formatMoney(a.balance, a.currency)}
            </div>
          </div>
        ))}
        <form onSubmit={addAccount} className="card p-4 space-y-2">
          <div className="text-xs font-semibold text-slate-300">Add Account / Wallet</div>
          <input
            className="input-field py-1.5 text-xs"
            placeholder="Account name"
            required
            value={accName}
            onChange={(e) => setAccName(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              className="input-field py-1.5 text-xs"
              value={accType}
              onChange={(e) => setAccType(e.target.value as Account["type"])}
            >
              <option value="BANK">BANK</option>
              <option value="CARD">CARD</option>
              <option value="WALLET">WALLET</option>
              <option value="CASH">CASH</option>
            </select>
            <input
              type="number"
              className="input-field py-1.5 text-xs"
              placeholder="Balance"
              value={accBalance}
              onChange={(e) => setAccBalance(e.target.value)}
            />
          </div>
          <button type="submit" className="btn-secondary w-full py-1.5 text-xs">
            <Plus className="w-3.5 h-3.5" /> Add Account
          </button>
        </form>
      </div>

      {/* Recurring Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="card p-5">
          <h3 className="text-base font-semibold text-white mb-4">New Recurring Rule</h3>
          <form onSubmit={addRecurring} className="space-y-3">
            <input
              className="input-field"
              placeholder="e.g., Spotify Family or House Rent"
              required
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                step="0.01"
                required
                className="input-field"
                placeholder="Amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <select
                className="input-field"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                {["INR", "USD", "EUR", "GBP"].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select
                className="input-field"
                value={pattern}
                onChange={(e) => setPattern(e.target.value)}
              >
                <option value="monthly:1">Monthly (1st)</option>
                <option value="monthly:15">Monthly (15th)</option>
                <option value="weekly">Weekly</option>
                <option value="daily">Daily</option>
              </select>
              <select
                className="input-field"
                value={type}
                onChange={(e) => setType(e.target.value as "EXPENSE" | "INCOME")}
              >
                <option value="EXPENSE">Expense</option>
                <option value="INCOME">Income</option>
              </select>
            </div>
            <select
              className="input-field"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Select Category</option>
              {categories
                .filter((c) => c.type === type)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
            <button type="submit" className="btn-primary w-full">
              <RefreshCw className="w-4 h-4" />
              Schedule Rule
            </button>
          </form>
        </div>

        <div className="lg:col-span-2 card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-400 bg-slate-950/60 border-b border-slate-800">
                  <th className="px-4 py-3 font-medium">Description</th>
                  <th className="px-4 py-3 font-medium">Cadence</th>
                  <th className="px-4 py-3 font-medium">Next Run</th>
                  <th className="px-4 py-3 font-medium text-right">Amount</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {recurring.map((r) => {
                  const isDue = r.active && new Date(r.nextRun) <= new Date();
                  return (
                    <tr key={r.id} className="hover:bg-slate-800/30">
                      <td className="px-4 py-3">
                        <div className="font-medium text-white">{r.description}</div>
                        <div className="text-xs text-slate-400">{r.categoryName || r.type}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-300">{r.pattern}</td>
                      <td className="px-4 py-3 text-xs">
                        <span
                          className={`px-2 py-0.5 rounded-full ${
                            isDue
                              ? "bg-amber-500/20 text-amber-300"
                              : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          {new Date(r.nextRun).toLocaleDateString()} {isDue ? "(Due)" : ""}
                        </span>
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-semibold ${
                          r.type === "INCOME" ? "text-emerald-400" : "text-white"
                        }`}
                      >
                        {formatMoney(r.amount, r.currency)}
                      </td>
                      <td className="px-4 py-3 text-right space-x-1">
                        <button
                          onClick={() => toggleRule(r)}
                          className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800"
                          title={r.active ? "Pause" : "Resume"}
                        >
                          {r.active ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 text-emerald-400" />}
                        </button>
                        <button
                          onClick={() => deleteRule(r.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
