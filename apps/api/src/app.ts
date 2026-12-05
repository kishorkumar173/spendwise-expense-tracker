import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import authRoutes from "./routes/auth.js";
import accountRoutes from "./routes/accounts.js";
import categoryRoutes from "./routes/categories.js";
import transactionRoutes from "./routes/transactions.js";
import budgetRoutes from "./routes/budgets.js";
import recurringRoutes from "./routes/recurring.js";
import importRoutes from "./routes/import.js";
import reportRoutes from "./routes/reports.js";
import fxRoutes from "./routes/fx.js";
import notificationRoutes from "./routes/notifications.js";
import { errorHandler } from "./middleware/auth.js";
import { getDbMode } from "./db/store.js";

export function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: false }));
  const configuredOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(",").map((o) => o.trim()).filter(Boolean)
    : [];

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || process.env.NODE_ENV !== "production") {
          return callback(null, true);
        }
        if (configuredOrigins.length === 0 || configuredOrigins.includes("*") || configuredOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error("Not allowed by CORS"));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: "2mb" }));
  if (process.env.NODE_ENV !== "test") {
    app.use(morgan("dev"));
  }

  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 600,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use(limiter);

  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "spendwise-api",
      dbMode: getDbMode(),
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/auth", authRoutes);
  app.use("/accounts", accountRoutes);
  app.use("/categories", categoryRoutes);
  app.use("/transactions", transactionRoutes);
  app.use("/budgets", budgetRoutes);
  app.use("/recurring", recurringRoutes);
  app.use("/import", importRoutes);
  app.use("/reports", reportRoutes);
  app.use("/fx", fxRoutes);
  app.use("/notifications", notificationRoutes);

  app.use(errorHandler);
  return app;
}
