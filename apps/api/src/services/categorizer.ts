import { CategoryRecord, CategoryRuleRecord, TransactionRecord } from "../types.js";

interface BuiltInRule {
  keywords: string[];
  categoryName: string;
  type: "EXPENSE" | "INCOME";
}

const BUILTIN_RULES: BuiltInRule[] = [
  {
    keywords: ["uber", "ola", "rapido", "metro", "irctc", "petrol", "fuel", "shell", "hpcl", "bpcl", "indigo", "air india", "parking", "toll", "fastag"],
    categoryName: "Transport",
    type: "EXPENSE",
  },
  {
    keywords: ["zomato", "swiggy", "cafe", "coffee", "starbucks", "blue tokai", "restaurant", "dominos", "pizza", "burger", "mcdonald", "kfc", "biryani", "bakery", "chai", "dining"],
    categoryName: "Food & Dining",
    type: "EXPENSE",
  },
  {
    keywords: ["zepto", "blinkit", "instamart", "bigbasket", "dmart", "supermarket", "grocery", "groceries", "vegetables", "fruits", "milk"],
    categoryName: "Groceries",
    type: "EXPENSE",
  },
  {
    keywords: ["amazon", "flipkart", "myntra", "ajio", "meesho", "nykaa", "apple", "croma", "ikea", "shopping", "mall"],
    categoryName: "Shopping",
    type: "EXPENSE",
  },
  {
    keywords: ["rent", "lease", "maintenance", "society", "nobroker", "housing", "mortgage", "furniture"],
    categoryName: "Housing",
    type: "EXPENSE",
  },
  {
    keywords: ["electricity", "bescom", "water", "gas", "airtel", "jio", "act fibernet", "broadband", "wifi", "recharge", "mobile", "utility", "bill"],
    categoryName: "Utilities",
    type: "EXPENSE",
  },
  {
    keywords: ["netflix", "spotify", "prime", "hotstar", "youtube", "chatgpt", "openai", "icloud", "github", "notion", "figma", "aws", "vercel", "subscription"],
    categoryName: "Subscriptions",
    type: "EXPENSE",
  },
  {
    keywords: ["apollo", "1mg", "pharmeasy", "hospital", "clinic", "pharmacy", "doctor", "dental", "gym", "cult.fit", "health", "medplus"],
    categoryName: "Health & Fitness",
    type: "EXPENSE",
  },
  {
    keywords: ["udemy", "coursera", "book", "tuition", "exam", "course", "workshop", "college", "university"],
    categoryName: "Education",
    type: "EXPENSE",
  },
  {
    keywords: ["salary", "payroll", "stipend", "paycheck", "bonus"],
    categoryName: "Salary",
    type: "INCOME",
  },
  {
    keywords: ["freelance", "consulting", "invoice", "upwork", "fiverr", "client payment"],
    categoryName: "Freelance",
    type: "INCOME",
  },
  {
    keywords: ["dividend", "interest", "zerodha", "groww", "mutual fund", "cashback", "refund"],
    categoryName: "Investments",
    type: "INCOME",
  },
];

export interface SuggestionResult {
  categoryId: string | null;
  categoryName: string | null;
  confidence: number;
  reason: string;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

export function suggestCategory(
  description: string,
  merchant: string | null | undefined,
  txnType: "EXPENSE" | "INCOME",
  categories: CategoryRecord[],
  userRules: CategoryRuleRecord[],
  historicalTxns: TransactionRecord[]
): SuggestionResult {
  const haystack = `${description || ""} ${merchant || ""}`.trim().toLowerCase();
  if (!haystack) {
    return { categoryId: null, categoryName: null, confidence: 0, reason: "No text provided" };
  }

  // 1. User-defined custom rules (highest priority)
  const sortedRules = [...userRules].sort((a, b) => b.priority - a.priority);
  for (const rule of sortedRules) {
    const kw = rule.keyword.trim().toLowerCase();
    if (kw && haystack.includes(kw)) {
      const cat = categories.find((c) => c.id === rule.categoryId);
      if (cat) {
        return {
          categoryId: cat.id,
          categoryName: cat.name,
          confidence: 0.98,
          reason: `Matched your custom rule "${rule.keyword}"`,
        };
      }
    }
  }

  // 2. Built-in merchant & keyword heuristics
  for (const rule of BUILTIN_RULES) {
    if (rule.type !== txnType) continue;
    const matchedKw = rule.keywords.find((kw) => haystack.includes(kw));
    if (matchedKw) {
      const matchedCategory = categories.find(
        (c) => c.type === txnType && c.name.toLowerCase() === rule.categoryName.toLowerCase()
      ) ?? categories.find(
        (c) => c.type === txnType && c.name.toLowerCase().includes(rule.categoryName.split(" ")[0].toLowerCase())
      );

      return {
        categoryId: matchedCategory?.id ?? null,
        categoryName: matchedCategory?.name ?? rule.categoryName,
        confidence: 0.9,
        reason: `Matched keyword "${matchedKw}"`,
      };
    }
  }

  // 3. Lightweight Naive-Bayes token similarity on user's past categorized transactions
  const inputTokens = tokenize(haystack);
  if (inputTokens.length > 0 && historicalTxns.length > 0) {
    const scores = new Map<string, number>();
    for (const txn of historicalTxns) {
      if (!txn.categoryId || txn.type !== txnType) continue;
      const pastTokens = new Set(tokenize(`${txn.description || ""} ${txn.merchant || ""}`));
      let overlap = 0;
      for (const tok of inputTokens) {
        if (pastTokens.has(tok)) overlap += 1;
      }
      if (overlap > 0) {
        scores.set(txn.categoryId, (scores.get(txn.categoryId) ?? 0) + overlap);
      }
    }

    let bestCatId: string | null = null;
    let bestScore = 0;
    for (const [catId, score] of scores.entries()) {
      if (score > bestScore) {
        bestScore = score;
        bestCatId = catId;
      }
    }

    if (bestCatId && bestScore > 0) {
      const cat = categories.find((c) => c.id === bestCatId);
      if (cat) {
        return {
          categoryId: cat.id,
          categoryName: cat.name,
          confidence: Math.min(0.85, 0.55 + bestScore * 0.1),
          reason: "Learned from your past transactions",
        };
      }
    }
  }

  return { categoryId: null, categoryName: null, confidence: 0, reason: "No rule matched" };
}
