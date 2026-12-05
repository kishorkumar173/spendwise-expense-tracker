export type SupportedCurrency = "INR" | "USD" | "EUR" | "GBP" | "AED" | "SGD" | "JPY";

export const CURRENCY_SYMBOLS: Record<SupportedCurrency, string> = {
  INR: "₹",
  USD: "$",
  EUR: "€",
  GBP: "£",
  AED: "د.إ",
  SGD: "S$",
  JPY: "¥",
};

export function formatMoney(amount: number, currency: string = "INR"): string {
  const sym = CURRENCY_SYMBOLS[currency as SupportedCurrency] ?? `${currency} `;
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString("en-IN", {
    minimumFractionDigits: currency === "JPY" ? 0 : 2,
    maximumFractionDigits: currency === "JPY" ? 0 : 2,
  });
  return amount < 0 ? `-${sym}${formatted}` : `${sym}${formatted}`;
}

export const CATEGORY_COLOR_PALETTE = [
  "#6366f1",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#ec4899",
  "#06b6d4",
  "#8b5cf6",
  "#14b8a6",
  "#f97316",
];
