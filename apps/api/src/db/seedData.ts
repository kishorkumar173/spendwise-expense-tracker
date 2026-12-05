import crypto from "crypto";
import bcrypt from "bcryptjs";
import {
  AccountRecord,
  BudgetRecord,
  CategoryRecord,
  CategoryRuleRecord,
  NotificationRecord,
  RecurringRuleRecord,
  TransactionRecord,
  UserRecord,
} from "../types.js";
import { convertCurrency } from "../services/fx.js";

export const DEFAULT_CATEGORIES: Array<{ name: string; type: "EXPENSE" | "INCOME"; icon: string; color: string }> = [
  { name: "Food & Dining", type: "EXPENSE", icon: "utensils", color: "#f59e0b" },
  { name: "Groceries", type: "EXPENSE", icon: "shopping-basket", color: "#10b981" },
  { name: "Transport", type: "EXPENSE", icon: "car", color: "#06b6d4" },
  { name: "Housing", type: "EXPENSE", icon: "home", color: "#6366f1" },
  { name: "Utilities", type: "EXPENSE", icon: "zap", color: "#8b5cf6" },
  { name: "Shopping", type: "EXPENSE", icon: "shopping-bag", color: "#ec4899" },
  { name: "Subscriptions", type: "EXPENSE", icon: "repeat", color: "#f97316" },
  { name: "Health & Fitness", type: "EXPENSE", icon: "heart-pulse", color: "#ef4444" },
  { name: "Education", type: "EXPENSE", icon: "graduation-cap", color: "#14b8a6" },
  { name: "Salary", type: "INCOME", icon: "briefcase", color: "#10b981" },
  { name: "Freelance", type: "INCOME", icon: "laptop", color: "#6366f1" },
  { name: "Investments", type: "INCOME", icon: "trending-up", color: "#06b6d4" },
];

export interface LocalDbSnapshot {
  users: UserRecord[];
  accounts: AccountRecord[];
  categories: CategoryRecord[];
  transactions: TransactionRecord[];
  budgets: BudgetRecord[];
  recurringRules: RecurringRuleRecord[];
  notifications: NotificationRecord[];
  categoryRules: CategoryRuleRecord[];
}

export function uid(prefix = "id"): string {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

export async function createDemoSeedSnapshot(): Promise<LocalDbSnapshot> {
  const now = new Date();
  const userId = "user_demo_spendwise";
  const passwordHash = await bcrypt.hash("Demo@1234", 10);

  const user: UserRecord = {
    id: userId,
    email: "demo@spendwise.app",
    password: passwordHash,
    name: "Aarav Sharma",
    currency: "INR",
    createdAt: new Date(now.getFullYear(), now.getMonth() - 3, 1).toISOString(),
  };

  const accounts: AccountRecord[] = [
    {
      id: "acc_hdfc",
      userId,
      name: "HDFC Salary Bank",
      type: "BANK",
      currency: "INR",
      balance: 142500,
      createdAt: user.createdAt,
    },
    {
      id: "acc_amex",
      userId,
      name: "Millennia Credit Card",
      type: "CARD",
      currency: "INR",
      balance: -18450,
      createdAt: user.createdAt,
    },
    {
      id: "acc_wise",
      userId,
      name: "Wise USD Wallet",
      type: "WALLET",
      currency: "USD",
      balance: 840,
      createdAt: user.createdAt,
    },
  ];

  const categories: CategoryRecord[] = DEFAULT_CATEGORIES.map((c, idx) => ({
    id: `cat_demo_${idx + 1}`,
    userId,
    name: c.name,
    type: c.type,
    icon: c.icon,
    color: c.color,
  }));

  const catByName = (name: string) => categories.find((c) => c.name === name)?.id ?? null;

  const isoDaysAgo = (daysAgo: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    return d.toISOString();
  };

  const rawTxns: Array<{
    daysAgo: number;
    amount: number;
    currency: string;
    type: "EXPENSE" | "INCOME";
    description: string;
    merchant: string;
    category: string;
    source: "manual" | "csv" | "ocr" | "recurring";
    accountId: string;
    tags?: string[];
  }> = [
    // Current month
    { daysAgo: 1, amount: 472.5, currency: "INR", type: "EXPENSE", description: "Blue Tokai Iced Coffee & Croissant", merchant: "Blue Tokai", category: "Food & Dining", source: "ocr", accountId: "acc_amex", tags: ["coffee", "cafe"] },
    { daysAgo: 2, amount: 1890, currency: "INR", type: "EXPENSE", description: "Zepto Weekly Fresh Groceries", merchant: "Zepto", category: "Groceries", source: "manual", accountId: "acc_hdfc", tags: ["groceries"] },
    { daysAgo: 2, amount: 20, currency: "USD", type: "EXPENSE", description: "OpenAI ChatGPT Plus Subscription", merchant: "OpenAI", category: "Subscriptions", source: "recurring", accountId: "acc_wise", tags: ["ai", "saas"] },
    { daysAgo: 3, amount: 540, currency: "INR", type: "EXPENSE", description: "Uber Airport & Office Commute", merchant: "Uber", category: "Transport", source: "csv", accountId: "acc_amex", tags: ["commute"] },
    { daysAgo: 4, amount: 85000, currency: "INR", type: "INCOME", description: "Monthly Tech Salary Credit", merchant: "TechNova Pvt Ltd", category: "Salary", source: "recurring", accountId: "acc_hdfc", tags: ["salary"] },
    { daysAgo: 5, amount: 18500, currency: "INR", type: "EXPENSE", description: "Apartment Monthly Rent", merchant: "Prestige Residency", category: "Housing", source: "recurring", accountId: "acc_hdfc", tags: ["rent"] },
    { daysAgo: 6, amount: 1299, currency: "INR", type: "EXPENSE", description: "Airtel Fiber Gigabit Broadband", merchant: "Airtel", category: "Utilities", source: "csv", accountId: "acc_hdfc", tags: ["internet"] },
    { daysAgo: 7, amount: 3450, currency: "INR", type: "EXPENSE", description: "Amazon Mechanical Keyboard", merchant: "Amazon", category: "Shopping", source: "manual", accountId: "acc_amex", tags: ["desk-setup"] },
    { daysAgo: 8, amount: 890, currency: "INR", type: "EXPENSE", description: "Swiggy Dinner Bowl", merchant: "Swiggy", category: "Food & Dining", source: "csv", accountId: "acc_amex", tags: ["dinner"] },
    { daysAgo: 9, amount: 280, currency: "USD", type: "INCOME", description: "UI Consulting Freelance Milestone", merchant: "Upwork Client", category: "Freelance", source: "manual", accountId: "acc_wise", tags: ["freelance"] },
    { daysAgo: 11, amount: 1450, currency: "INR", type: "EXPENSE", description: "Cult.fit Gym & Apollo Vitamins", merchant: "Cult.fit", category: "Health & Fitness", source: "manual", accountId: "acc_hdfc", tags: ["fitness"] },
    { daysAgo: 12, amount: 649, currency: "INR", type: "EXPENSE", description: "Netflix 4K Ultra HD", merchant: "Netflix", category: "Subscriptions", source: "recurring", accountId: "acc_amex", tags: ["streaming"] },
    // Previous month
    { daysAgo: 33, amount: 85000, currency: "INR", type: "INCOME", description: "Monthly Tech Salary Credit", merchant: "TechNova Pvt Ltd", category: "Salary", source: "recurring", accountId: "acc_hdfc" },
    { daysAgo: 35, amount: 18500, currency: "INR", type: "EXPENSE", description: "Apartment Monthly Rent", merchant: "Prestige Residency", category: "Housing", source: "recurring", accountId: "acc_hdfc" },
    { daysAgo: 37, amount: 4200, currency: "INR", type: "EXPENSE", description: "Blinkit & BigBasket Pantry Restock", merchant: "BigBasket", category: "Groceries", source: "csv", accountId: "acc_hdfc" },
    { daysAgo: 40, amount: 2650, currency: "INR", type: "EXPENSE", description: "Zomato Weekend Team Lunch", merchant: "Zomato", category: "Food & Dining", source: "manual", accountId: "acc_amex" },
    { daysAgo: 42, amount: 15, currency: "EUR", type: "EXPENSE", description: "JetBrains Educational License", merchant: "JetBrains", category: "Education", source: "manual", accountId: "acc_wise" },
    { daysAgo: 45, amount: 2100, currency: "INR", type: "EXPENSE", description: "BESCOM Electricity & Gas Bill", merchant: "BESCOM", category: "Utilities", source: "csv", accountId: "acc_hdfc" },
    { daysAgo: 49, amount: 6800, currency: "INR", type: "INCOME", description: "Mutual Fund Dividend Payout", merchant: "Groww", category: "Investments", source: "manual", accountId: "acc_hdfc" },
    // 2 months ago
    { daysAgo: 64, amount: 82000, currency: "INR", type: "INCOME", description: "Monthly Tech Salary Credit", merchant: "TechNova Pvt Ltd", category: "Salary", source: "recurring", accountId: "acc_hdfc" },
    { daysAgo: 66, amount: 18500, currency: "INR", type: "EXPENSE", description: "Apartment Monthly Rent", merchant: "Prestige Residency", category: "Housing", source: "recurring", accountId: "acc_hdfc" },
    { daysAgo: 69, amount: 5200, currency: "INR", type: "EXPENSE", description: "Flipkart Running Shoes", merchant: "Flipkart", category: "Shopping", source: "manual", accountId: "acc_amex" },
    { daysAgo: 72, amount: 3100, currency: "INR", type: "EXPENSE", description: "Uber & Metro Monthly Commute", merchant: "Uber", category: "Transport", source: "csv", accountId: "acc_amex" },
    { daysAgo: 75, amount: 3800, currency: "INR", type: "EXPENSE", description: "Groceries & Organic Produce", merchant: "DMart", category: "Groceries", source: "manual", accountId: "acc_hdfc" },
  ];

  const transactions: TransactionRecord[] = rawTxns.map((t, i) => {
    const { amountBase, fxRateUsed } = convertCurrency(t.amount, t.currency, user.currency);
    return {
      id: `txn_demo_${i + 1}`,
      userId,
      accountId: t.accountId,
      amount: t.amount,
      currency: t.currency,
      amountBase,
      fxRateUsed,
      type: t.type,
      description: t.description,
      merchant: t.merchant,
      categoryId: catByName(t.category),
      date: isoDaysAgo(t.daysAgo),
      source: t.source,
      recurringId: null,
      tags: t.tags ?? [],
      createdAt: isoDaysAgo(t.daysAgo),
    };
  });

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

  const budgets: BudgetRecord[] = [
    {
      id: "bgt_demo_1",
      userId,
      categoryId: catByName("Food & Dining"),
      period: "monthly",
      amount: 5000,
      currency: "INR",
      alertThreshold: 80,
      startOn: monthStart,
      createdAt: monthStart,
    },
    {
      id: "bgt_demo_2",
      userId,
      categoryId: catByName("Groceries"),
      period: "monthly",
      amount: 6000,
      currency: "INR",
      alertThreshold: 80,
      startOn: monthStart,
      createdAt: monthStart,
    },
    {
      id: "bgt_demo_3",
      userId,
      categoryId: catByName("Subscriptions"),
      period: "monthly",
      amount: 2500,
      currency: "INR",
      alertThreshold: 80,
      startOn: monthStart,
      createdAt: monthStart,
    },
    {
      id: "bgt_demo_4",
      userId,
      categoryId: catByName("Shopping"),
      period: "monthly",
      amount: 4000,
      currency: "INR",
      alertThreshold: 80,
      startOn: monthStart,
      createdAt: monthStart,
    },
    {
      id: "bgt_demo_5",
      userId,
      categoryId: null, // Overall monthly spend cap
      period: "monthly",
      amount: 45000,
      currency: "INR",
      alertThreshold: 80,
      startOn: monthStart,
      createdAt: monthStart,
    },
  ];

  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString();
  const yesterday = isoDaysAgo(1);

  const recurringRules: RecurringRuleRecord[] = [
    {
      id: "rec_demo_1",
      userId,
      pattern: "monthly:1",
      amount: 18500,
      currency: "INR",
      type: "EXPENSE",
      categoryId: catByName("Housing"),
      accountId: "acc_hdfc",
      description: "Apartment Monthly Rent",
      nextRun: nextMonth,
      lastRun: isoDaysAgo(5),
      active: true,
      createdAt: user.createdAt,
    },
    {
      id: "rec_demo_2",
      userId,
      pattern: "monthly:15",
      amount: 20,
      currency: "USD",
      type: "EXPENSE",
      categoryId: catByName("Subscriptions"),
      accountId: "acc_wise",
      description: "ChatGPT Plus (USD)",
      nextRun: nextMonth,
      lastRun: isoDaysAgo(2),
      active: true,
      createdAt: user.createdAt,
    },
    {
      id: "rec_demo_3",
      userId,
      pattern: "monthly:1",
      amount: 85000,
      currency: "INR",
      type: "INCOME",
      categoryId: catByName("Salary"),
      accountId: "acc_hdfc",
      description: "TechNova Monthly Salary",
      nextRun: nextMonth,
      lastRun: isoDaysAgo(4),
      active: true,
      createdAt: user.createdAt,
    },
    {
      id: "rec_demo_4",
      userId,
      pattern: "monthly:5",
      amount: 649,
      currency: "INR",
      type: "EXPENSE",
      categoryId: catByName("Subscriptions"),
      accountId: "acc_amex",
      description: "Netflix 4K Subscription (Due)",
      nextRun: yesterday,
      lastRun: isoDaysAgo(32),
      active: true,
      createdAt: user.createdAt,
    },
  ];

  const notifications: NotificationRecord[] = [
    {
      id: "notif_demo_1",
      userId,
      title: "Shopping Budget at 86%",
      message: "You have spent ₹3,450 of your ₹4,000 monthly Shopping budget.",
      severity: "warning",
      read: false,
      createdAt: isoDaysAgo(1),
    },
    {
      id: "notif_demo_2",
      userId,
      title: "Subscriptions Budget at 94%",
      message: "Multi-currency USD + INR subscriptions total ₹2,339 against your ₹2,500 limit.",
      severity: "warning",
      read: false,
      createdAt: isoDaysAgo(2),
    },
    {
      id: "notif_demo_3",
      userId,
      title: "Recurring Salary Credited",
      message: "₹85,000 from TechNova Pvt Ltd was recorded in HDFC Salary Bank.",
      severity: "info",
      read: true,
      createdAt: isoDaysAgo(4),
    },
  ];

  const categoryRules: CategoryRuleRecord[] = [
    {
      id: "rule_demo_1",
      userId,
      keyword: "blue tokai",
      categoryId: catByName("Food & Dining")!,
      priority: 20,
      createdAt: user.createdAt,
    },
    {
      id: "rule_demo_2",
      userId,
      keyword: "technova",
      categoryId: catByName("Salary")!,
      priority: 20,
      createdAt: user.createdAt,
    },
  ];

  return {
    users: [user],
    accounts,
    categories,
    transactions,
    budgets,
    recurringRules,
    notifications,
    categoryRules,
  };
}
