export type CategoryType = "EXPENSE" | "INCOME";
export type AccountType = "BANK" | "CARD" | "CASH" | "WALLET";
export type TxnSource = "manual" | "csv" | "ocr" | "recurring";

export interface UserRecord {
  id: string;
  email: string;
  password: string;
  name: string | null;
  currency: string;
  createdAt: string;
}

export interface AccountRecord {
  id: string;
  userId: string;
  name: string;
  type: AccountType;
  currency: string;
  balance: number;
  createdAt: string;
}

export interface CategoryRecord {
  id: string;
  userId: string;
  name: string;
  type: CategoryType;
  icon: string | null;
  color: string | null;
}

export interface TransactionRecord {
  id: string;
  userId: string;
  accountId: string | null;
  amount: number;
  currency: string;
  amountBase: number;
  fxRateUsed: number;
  type: CategoryType;
  description: string | null;
  merchant: string | null;
  categoryId: string | null;
  date: string;
  source: TxnSource;
  recurringId: string | null;
  tags: string[];
  createdAt: string;
}

export interface BudgetRecord {
  id: string;
  userId: string;
  categoryId: string | null;
  period: "monthly" | "weekly";
  amount: number;
  currency: string;
  alertThreshold: number;
  startOn: string;
  createdAt: string;
}

export interface RecurringRuleRecord {
  id: string;
  userId: string;
  pattern: string;
  amount: number;
  currency: string;
  type: CategoryType;
  categoryId: string | null;
  accountId: string | null;
  description: string | null;
  nextRun: string;
  lastRun: string | null;
  active: boolean;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  title: string;
  message: string;
  severity: "info" | "warning" | "danger";
  read: boolean;
  createdAt: string;
}

export interface CategoryRuleRecord {
  id: string;
  userId: string;
  keyword: string;
  categoryId: string;
  priority: number;
  createdAt: string;
}
