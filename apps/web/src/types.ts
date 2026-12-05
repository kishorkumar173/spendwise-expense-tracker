export interface User {
  id: string;
  email: string;
  name: string | null;
  currency: string;
}

export interface Account {
  id: string;
  name: string;
  type: "BANK" | "CARD" | "CASH" | "WALLET";
  currency: string;
  balance: number;
}

export interface Category {
  id: string;
  name: string;
  type: "EXPENSE" | "INCOME";
  icon: string | null;
  color: string | null;
}

export interface Transaction {
  id: string;
  accountId: string | null;
  amount: number;
  currency: string;
  amountBase: number;
  fxRateUsed: number;
  type: "EXPENSE" | "INCOME";
  description: string | null;
  merchant: string | null;
  categoryId: string | null;
  category: Category | null;
  account: Account | null;
  date: string;
  source: "manual" | "csv" | "ocr" | "recurring";
  tags: string[];
}

export interface BudgetStatus {
  budget: {
    id: string;
    categoryId: string | null;
    period: "monthly" | "weekly";
    amount: number;
    currency: string;
    alertThreshold: number;
  };
  categoryName: string;
  categoryColor: string;
  spentBase: number;
  limitBase: number;
  remainingBase: number;
  percentUsed: number;
  status: "healthy" | "warning" | "exceeded";
  projectedBase: number;
}

export interface RecurringRule {
  id: string;
  pattern: string;
  amount: number;
  currency: string;
  type: "EXPENSE" | "INCOME";
  categoryId: string | null;
  categoryName: string | null;
  accountId: string | null;
  description: string | null;
  nextRun: string;
  lastRun: string | null;
  active: boolean;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  severity: "info" | "warning" | "danger";
  read: boolean;
  createdAt: string;
}

export interface SummaryReport {
  baseCurrency: string;
  monthIncome: number;
  monthSpend: number;
  prevMonthSpend: number;
  spendDeltaPct: number;
  net: number;
  savingsRate: number;
  safeDailySpend: number;
  transactionCount: number;
  accountCount: number;
}

export interface CashflowPoint {
  month: string;
  income: number;
  expense: number;
  net: number;
}

export interface CategoryBreakdown {
  name: string;
  color: string;
  amount: number;
  count: number;
}

export interface InsightItem {
  type: "tip" | "warning" | "positive";
  title: string;
  detail: string;
}
