import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  FileSpreadsheet,
  Globe,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
  PiggyBank,
  Repeat,
  TrendingUp,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { apiFetch, flushOfflineQueue, getOfflineQueueCount } from "./lib/api";
import {
  Account,
  BudgetStatus,
  CashflowPoint,
  Category,
  CategoryBreakdown,
  InsightItem,
  NotificationItem,
  RecurringRule,
  SummaryReport,
  Transaction,
  User,
} from "./types";
import { AuthScreen } from "./components/AuthScreen";
import { DashboardView } from "./components/DashboardView";
import { TransactionsView } from "./components/TransactionsView";
import { ImportView } from "./components/ImportView";
import { BudgetsView } from "./components/BudgetsView";
import { RecurringAccountsView } from "./components/RecurringAccountsView";
import { SettingsReportsView } from "./components/SettingsReportsView";

type TabId = "dashboard" | "transactions" | "import" | "budgets" | "recurring" | "fx";

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: typeof LayoutDashboard }> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "transactions", label: "Transactions", icon: ListOrdered },
  { id: "import", label: "Import CSV / OCR", icon: FileSpreadsheet },
  { id: "budgets", label: "Budgets & Alerts", icon: PiggyBank },
  { id: "recurring", label: "Recurring & Accounts", icon: Repeat },
  { id: "fx", label: "Multi-Currency & Rules", icon: Globe },
];

export default function App() {
  const [token, setToken] = useState<string>(() => localStorage.getItem("spendwise_token") || "");
  const [user, setUser] = useState<User | null>(() => {
    try {
      const raw = localStorage.getItem("spendwise_user");
      return raw ? (JSON.parse(raw) as User) : null;
    } catch {
      return null;
    }
  });

  const [tab, setTab] = useState<TabId>("dashboard");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [quickAddTick, setQuickAddTick] = useState(0);
  const [online, setOnline] = useState<boolean>(navigator.onLine);
  const [offlineCount, setOfflineCount] = useState<number>(getOfflineQueueCount());

  const [summary, setSummary] = useState<SummaryReport | null>(null);
  const [cashflow, setCashflow] = useState<CashflowPoint[]>([]);
  const [categoryData, setCategoryData] = useState<CategoryBreakdown[]>([]);
  const [budgets, setBudgets] = useState<BudgetStatus[]>([]);
  const [insights, setInsights] = useState<InsightItem[]>([]);
  const [recentTxns, setRecentTxns] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [recurring, setRecurring] = useState<RecurringRule[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const logout = useCallback(() => {
    localStorage.removeItem("spendwise_token");
    localStorage.removeItem("spendwise_user");
    setToken("");
    setUser(null);
  }, []);

  const loadAll = useCallback(async () => {
    if (!token) return;
    try {
      const [me, sum, cf, catBreak, bdg, ins, txns, cats, accs, recs, notifs] = await Promise.all([
        apiFetch<{ user: User }>("/auth/me", token),
        apiFetch<SummaryReport>("/reports/summary", token),
        apiFetch<CashflowPoint[]>("/reports/cashflow?months=6", token),
        apiFetch<CategoryBreakdown[]>("/reports/categories", token),
        apiFetch<BudgetStatus[]>("/budgets", token),
        apiFetch<InsightItem[]>("/reports/insights", token),
        apiFetch<{ items: Transaction[] }>("/transactions?page=1&size=8", token),
        apiFetch<Category[]>("/categories", token),
        apiFetch<Account[]>("/accounts", token),
        apiFetch<RecurringRule[]>("/recurring", token),
        apiFetch<NotificationItem[]>("/notifications", token),
      ]);
      setUser(me.user);
      localStorage.setItem("spendwise_user", JSON.stringify(me.user));
      setSummary(sum);
      setCashflow(cf);
      setCategoryData(catBreak);
      setBudgets(bdg);
      setInsights(ins);
      setRecentTxns(txns.items);
      setCategories(cats);
      setAccounts(accs);
      setRecurring(recs);
      setNotifications(notifs);
    } catch (err: unknown) {
      if (err instanceof Error && err.message.toLowerCase().includes("token")) {
        logout();
      }
    }
  }, [token, logout]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const onOnline = async () => {
      setOnline(true);
      if (token) {
        const synced = await flushOfflineQueue(token);
        setOfflineCount(getOfflineQueueCount());
        if (synced > 0) loadAll();
      }
    };
    const onOffline = () => {
      setOnline(false);
      setOfflineCount(getOfflineQueueCount());
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [token, loadAll]);

  if (!token || !user) {
    return (
      <AuthScreen
        onSuccess={(newToken, newUser) => {
          localStorage.setItem("spendwise_token", newToken);
          localStorage.setItem("spendwise_user", JSON.stringify(newUser));
          setToken(newToken);
          setUser(newUser);
        }}
      />
    );
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  async function markAllRead() {
    await apiFetch("/notifications/read-all", token, { method: "POST" });
    loadAll();
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 border-r border-slate-800/80 bg-slate-950/95 p-4 justify-between sticky top-0 h-screen">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2 pt-1">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <TrendingUp className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-bold text-white tracking-tight leading-none">SpendWise</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Smart Finance PWA</div>
            </div>
          </div>

          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                    active
                      ? "bg-indigo-600 text-white shadow-lg shadow-indigo-600/20"
                      : "text-slate-400 hover:text-slate-100 hover:bg-slate-900"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t border-slate-800 pt-4">
          <div className="px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-800">
            <div className="text-xs font-semibold text-white truncate">{user.name || user.email}</div>
            <div className="text-[11px] text-slate-400 truncate">{user.email}</div>
            <div className="mt-1.5 flex items-center gap-2 text-[11px]">
              {online ? (
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <Wifi className="w-3 h-3" /> Synced ({user.currency})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-400">
                  <WifiOff className="w-3 h-3" /> Offline ({offlineCount} queued)
                </span>
              )}
            </div>
          </div>
          <button onClick={logout} className="btn-secondary w-full py-2 text-xs">
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md px-4 lg:px-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenu(true)}
              className="lg:hidden p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="lg:hidden font-bold text-white">SpendWise</span>
            <span className="hidden lg:inline text-xs text-slate-400">
              {NAV_ITEMS.find((n) => n.id === tab)?.label}
            </span>
          </div>

          <div className="flex items-center gap-3 relative">
            <button
              onClick={() => setShowNotifs((v) => !v)}
              className="relative p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white transition"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {showNotifs && (
              <div className="absolute right-0 top-12 w-80 sm:w-96 card p-4 z-50 space-y-3 shadow-2xl">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">Alerts &amp; Nudges</span>
                  <button
                    onClick={markAllRead}
                    className="text-xs text-indigo-400 hover:underline"
                  >
                    Mark all read
                  </button>
                </div>
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="text-xs text-slate-500 py-4 text-center">No alerts yet</div>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`p-3 rounded-xl border text-xs ${
                          n.read
                            ? "bg-slate-950/60 border-slate-800 text-slate-400"
                            : "bg-indigo-500/10 border-indigo-500/30 text-slate-200"
                        }`}
                      >
                        <div className="font-semibold text-white">{n.title}</div>
                        <div className="mt-0.5">{n.message}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileMenu && (
          <div className="fixed inset-0 z-50 lg:hidden bg-black/70 backdrop-blur-sm flex">
            <div className="w-64 bg-slate-950 border-r border-slate-800 p-4 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">SpendWise</span>
                  <button onClick={() => setMobileMenu(false)} className="p-1.5 text-slate-400">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <nav className="space-y-1">
                  {NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          setTab(item.id);
                          setMobileMenu(false);
                        }}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm ${
                          tab === item.id
                            ? "bg-indigo-600 text-white"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {item.label}
                      </button>
                    );
                  })}
                </nav>
              </div>
              <button onClick={logout} className="btn-secondary w-full py-2 text-xs">
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          </div>
        )}

        {/* Active View */}
        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
          {tab === "dashboard" && (
            <DashboardView
              summary={summary}
              cashflow={cashflow}
              categoryData={categoryData}
              budgets={budgets}
              insights={insights}
              recentTxns={recentTxns}
              onNavigate={(t) => setTab(t as TabId)}
              onQuickAdd={() => {
                setTab("transactions");
                setQuickAddTick((n) => n + 1);
              }}
            />
          )}
          {tab === "transactions" && (
            <TransactionsView
              token={token}
              baseCurrency={user.currency}
              categories={categories}
              accounts={accounts}
              onChanged={loadAll}
              openModalTrigger={quickAddTick}
            />
          )}
          {tab === "import" && (
            <ImportView token={token} categories={categories} onImported={loadAll} />
          )}
          {tab === "budgets" && (
            <BudgetsView
              token={token}
              baseCurrency={user.currency}
              budgets={budgets}
              categories={categories}
              onChanged={loadAll}
            />
          )}
          {tab === "recurring" && (
            <RecurringAccountsView
              token={token}
              baseCurrency={user.currency}
              recurring={recurring}
              accounts={accounts}
              categories={categories}
              onChanged={loadAll}
            />
          )}
          {tab === "fx" && (
            <SettingsReportsView
              token={token}
              user={user}
              categories={categories}
              onUserUpdated={(updated) => {
                setUser(updated);
                loadAll();
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}
