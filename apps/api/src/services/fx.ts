// Rates expressed as 1 USD -> X currency
const DEFAULT_USD_RATES: Record<string, number> = {
  USD: 1,
  INR: 84.5,
  EUR: 0.92,
  GBP: 0.79,
  AED: 3.67,
  SGD: 1.34,
  JPY: 151.2,
};

let customUsdRates: Record<string, number> = { ...DEFAULT_USD_RATES };

export function getSupportedCurrencies(): string[] {
  return Object.keys(customUsdRates);
}

export function getUsdRates(): Record<string, number> {
  return { ...customUsdRates };
}

export function setCustomRates(updates: Record<string, number>): Record<string, number> {
  for (const [code, rate] of Object.entries(updates)) {
    const upper = code.toUpperCase();
    if (Number.isFinite(rate) && rate > 0 && upper !== "USD") {
      customUsdRates[upper] = Number(rate.toFixed(6));
    }
  }
  return getUsdRates();
}

export function resetDefaultRates(): Record<string, number> {
  customUsdRates = { ...DEFAULT_USD_RATES };
  return getUsdRates();
}

export function getFxRate(fromCurrency: string, toCurrency: string): number {
  const from = fromCurrency.toUpperCase();
  const to = toCurrency.toUpperCase();
  if (from === to) return 1;

  const fromPerUsd = customUsdRates[from] ?? 1;
  const toPerUsd = customUsdRates[to] ?? 1;
  return Number((toPerUsd / fromPerUsd).toFixed(6));
}

export function convertCurrency(
  amount: number,
  fromCurrency: string,
  toCurrency: string
): { amountBase: number; fxRateUsed: number } {
  const rate = getFxRate(fromCurrency, toCurrency);
  const amountBase = Number((amount * rate).toFixed(2));
  return { amountBase, fxRateUsed: rate };
}

export function getRatesForBase(baseCurrency: string): Record<string, number> {
  const base = baseCurrency.toUpperCase();
  const result: Record<string, number> = {};
  for (const code of Object.keys(customUsdRates)) {
    result[code] = getFxRate(code, base);
  }
  return result;
}
