import { useEffect, useState } from "react";
import { Download, Plus, Search, Sparkles, Trash2, WifiOff } from "lucide-react";
import { apiFetch, API_BASE, formatMoney, queueOfflineTransaction } from "../lib/api";
import { Account, Category, Transaction } from "../types";

interface TransactionsViewProps {
  token: string;
  baseCurrency: string;
  categories: Category[];
  accounts: Account[];
  onChanged: () => void;
  openModalTrigger?: number;
}

export function TransactionsView({
  token,
  baseCurrency,
  categories,
  accounts,
  onChanged,
  openModalTrigger,
}: TransactionsViewProps) {
  const [items, setItems] = useState<Transaction[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [loading, setLoading] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    amount: "",
    currency: baseCurrency,
    type: "EXPENSE" as "EXPENSE" | "INCOME",
    description: "",
    merchant: "",
    categoryId: "",
    accountId: accounts[0]?.id || "",
    date: new Date().toISOString().slice(0, 10),
  });
  const [suggestion, setSuggestion] = useState<{
    categoryId: string | null;
    categoryName: string | null;
    reason: string;
  } | null>(null);
  const [statusMsg, setStatusMsg] = useState("");

  useEffect(() => {
    if (openModalTrigger && openModalTrigger > 0) {
      setShowModal(true);
    }
  }, [openModalTrigger]);

  async function fetchTxns() {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        size: "12",
        ...(search ? { search } : {}),
        ...(filterType ? { type: filterType } : {}),
        ...(filterCategory ? { categoryId: filterCategory } : {}),
      });
      const res = await apiFetch<{
        items: Transaction[];
        total: number;
        totalPages: number;
      }>(`/transactions?${qs.toString()}`, token);
      setItems(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchTxns();
  }, [page, search, filterType, filterCategory]);

  // Live auto-categorization suggestion as user types
  useEffect(() => {
    if (!showModal || form.description.trim().length < 3) {
      setSuggestion(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const s = await apiFetch<{
          categoryId: string | null;
          categoryName: string | null;
          reason: string;
        }>("/categories/suggest", token, {
          method: "POST",
          body: JSON.stringify({
            description: form.description,
            merchant: form.merchant,
            type: form.type,
          }),
        });
        setSuggestion(s.categoryName ? s : null);
      } catch {
        // ignore offline
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [form.description, form.merchant, form.type, showModal]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      amount: Number(form.amount),
      currency: form.currency,
      type: form.type,
      description: form.description,
      merchant: form.merchant || undefined,
      categoryId: form.categoryId || suggestion?.categoryId || null,
      accountId: form.accountId || null,
      date: form.date,
      source: "manual",
    };

    if (!navigator.onLine) {
      const count = queueOfflineTransaction(payload);
      setStatusMsg(`Offline: Transaction queued locally (${count} pending sync).`);
      setShowModal(false);
      return;
    }

    await apiFetch("/transactions", token, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setForm({
      amount: "",
      currency: baseCurrency,
      type: "EXPENSE",
      description: "",
      merchant: "",
      categoryId: "",
      accountId: accounts[0]?.id || "",
      date: new Date().toISOString().slice(0, 10),
    });
    setShowModal(false);
    setStatusMsg("Transaction saved & auto-categorized.");
    fetchTxns();
    onChanged();
  }

  async function handleDelete(id: string) {
    await apiFetch(`/transactions/${id}`, token, { method: "DELETE" });
    fetchTxns();
    onChanged();
  }

  async function handleExportCsv() {
    const res = await fetch(`${API_BASE}/reports/export.csv`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const text = await res.text();
    const blob = new Blob([text], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "spendwise-transactions.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-white">Transactions Ledger</h2>
          <p className="text-sm text-slate-400">{total} total records with FX conversion</p>
        </div>
        <div className="flex gap-2.5">
          <button onClick={handleExportCsv} className="btn-secondary">
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button onClick={() => setShowModal(true)} className="btn-primary">
            <Plus className="w-4 h-4" />
            New Transaction
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between">
          <span>{statusMsg}</span>
          <button onClick={() => setStatusMsg("")} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="card p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="relative md:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            className="input-field pl-10"
            placeholder="Search description, merchant, tag..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
          />
        </div>
        <select
          className="input-field"
          value={filterType}
          onChange={(e) => {
            setPage(1);
            setFilterType(e.target.value);
          }}
        >
          <option value="">All Types</option>
          <option value="EXPENSE">Expenses Only</option>
          <option value="INCOME">Income Only</option>
        </select>
        <select
          className="input-field"
          value={filterCategory}
          onChange={(e) => {
            setPage(1);
            setFilterCategory(e.target.value);
          }}
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.type})
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-400 bg-slate-950/60 border-b border-slate-800">
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Description</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Account</th>
                <th className="px-4 py-3 font-medium">Source</th>
                <th className="px-4 py-3 font-medium text-right">Amount</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    Loading transactions...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    No matching transactions found.
                  </td>
                </tr>
              ) : (
                items.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-800/30">
                    <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                      {new Date(t.date).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-white">{t.description || "—"}</div>
                      {t.merchant && <div className="text-xs text-slate-400">{t.merchant}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs bg-slate-800 text-slate-200">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: t.category?.color || "#64748b" }}
                        />
                        {t.category?.name || "Uncategorized"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400">{t.account?.name || "—"}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-[11px] uppercase text-slate-300">
                        {t.source}
                      </span>
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-semibold whitespace-nowrap ${
                        t.type === "INCOME" ? "text-emerald-400" : "text-slate-100"
                      }`}
                    >
                      {t.type === "INCOME" ? "+" : "-"}
                      {formatMoney(t.amount, t.currency)}
                      {t.currency !== baseCurrency && (
                        <span className="block text-[11px] font-normal text-slate-400">
                          ≈ {formatMoney(t.amountBase, baseCurrency)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => handleDelete(t.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition"
                        title="Delete transaction"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="btn-secondary py-1.5 px-3 text-xs"
            >
              Prev
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="btn-secondary py-1.5 px-3 text-xs"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Add Transaction Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Add Transaction</h3>
              {!navigator.onLine && (
                <span className="inline-flex items-center gap-1 text-xs text-amber-300">
                  <WifiOff className="w-3.5 h-3.5" /> Offline Queue Active
                </span>
              )}
            </div>
            <form onSubmit={handleCreate} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-950 rounded-xl border border-slate-800">
                {(["EXPENSE", "INCOME"] as const).map((tp) => (
                  <button
                    type="button"
                    key={tp}
                    onClick={() => setForm((f) => ({ ...f, type: tp, categoryId: "" }))}
                    className={`py-2 rounded-lg text-xs font-semibold transition ${
                      form.type === tp
                        ? tp === "EXPENSE"
                          ? "bg-rose-600 text-white"
                          : "bg-emerald-600 text-white"
                        : "text-slate-400"
                    }`}
                  >
                    {tp}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs text-slate-400 mb-1">Amount</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    className="input-field"
                    placeholder="450.00"
                    value={form.amount}
                    onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Currency</label>
                  <select
                    className="input-field"
                    value={form.currency}
                    onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))}
                  >
                    {["INR", "USD", "EUR", "GBP", "AED", "SGD", "JPY"].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Description</label>
                <input
                  className="input-field"
                  placeholder="e.g., Swiggy dinner order or Uber Airport"
                  required
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                />
                {suggestion && (
                  <div className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-xs">
                    <Sparkles className="w-3.5 h-3.5" />
                    Auto-suggested: <strong>{suggestion.categoryName}</strong> ({suggestion.reason})
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Category</label>
                  <select
                    className="input-field"
                    value={form.categoryId}
                    onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))}
                  >
                    <option value="">
                      {suggestion?.categoryName
                        ? `Auto (${suggestion.categoryName})`
                        : "Auto-categorize"}
                    </option>
                    {categories
                      .filter((c) => c.type === form.type)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Date</label>
                  <input
                    type="date"
                    className="input-field"
                    value={form.date}
                    onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Account</label>
                <select
                  className="input-field"
                  value={form.accountId}
                  onChange={(e) => setForm((f) => ({ ...f, accountId: e.target.value }))}
                >
                  <option value="">No specific account</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.currency})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Save Transaction
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
