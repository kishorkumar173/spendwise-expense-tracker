function resolveApiBase(): string {
  const configured = import.meta.env.VITE_API_URL;
  // In local dev/LAN (localhost, 127.0.0.1, 192.168.x.x), use the Vite /api proxy
  // so requests stay same-origin and work from desktop, LAN, and mobile devices.
  if (import.meta.env.DEV) {
    return "/api";
  }
  if (configured) return configured;
  if (typeof window !== "undefined") {
    return `${window.location.protocol}//${window.location.hostname}:3001`;
  }
  return "http://localhost:3001";
}

export const API_BASE = resolveApiBase();

const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: "₹",
  USD: "$",
  EUR: "€",
  GBP: "£",
  AED: "د.إ",
  SGD: "S$",
  JPY: "¥",
};

export function formatMoney(amount: number, currency = "INR"): string {
  const sym = CURRENCY_SYMBOLS[currency] ?? `${currency} `;
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString("en-IN", {
    minimumFractionDigits: currency === "JPY" ? 0 : 2,
    maximumFractionDigits: currency === "JPY" ? 0 : 2,
  });
  return amount < 0 ? `-${sym}${formatted}` : `${sym}${formatted}`;
}

export async function apiFetch<T>(
  path: string,
  token: string | null,
  options: RequestInit = {}
): Promise<T> {
  const isFormData = options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch {
    throw new Error("Unable to reach the SpendWise API server. Please check that the backend is running.");
  }
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (Array.isArray(errBody.details) && errBody.details.length > 0) {
        message = errBody.details.map((d: { message?: string }) => d.message).filter(Boolean).join(", ");
      } else {
        message = errBody.error || message;
      }
    } catch {
      // ignore parse failure
    }
    throw new Error(message);
  }
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("text/csv")) {
    return (await res.text()) as unknown as T;
  }
  return res.json() as Promise<T>;
}

const OFFLINE_QUEUE_KEY = "spendwise_offline_queue";

export function queueOfflineTransaction(payload: Record<string, unknown>) {
  const existing = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || "[]");
  existing.push({ ...payload, queuedAt: new Date().toISOString() });
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(existing));
  return existing.length;
}

export function getOfflineQueueCount(): number {
  try {
    return JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || "[]").length;
  } catch {
    return 0;
  }
}

export async function flushOfflineQueue(token: string): Promise<number> {
  const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
  if (!raw) return 0;
  const items = JSON.parse(raw) as Array<Record<string, unknown>>;
  if (!items.length) return 0;

  let synced = 0;
  const remaining: Array<Record<string, unknown>> = [];
  for (const item of items) {
    try {
      await apiFetch("/transactions", token, {
        method: "POST",
        body: JSON.stringify(item),
      });
      synced += 1;
    } catch {
      remaining.push(item);
    }
  }
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
  return synced;
}
