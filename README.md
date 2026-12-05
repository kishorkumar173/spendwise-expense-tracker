# SpendWise — Smart Expense Tracker Web App

An advanced, full-stack Personal Finance, Multi-Currency Expense Tracking, Budget Burn Alerting, and Cashflow Analytics Progressive Web App (PWA).

## Architecture & Tech Stack
- **Frontend (`apps/web`)**: React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide Icons, PWA Service Worker + Offline Transaction Queue
- **Backend (`apps/api`)**: Node.js, Express, TypeScript, Prisma ORM (PostgreSQL 16 + automatic local JSON fallback in dev), JWT Auth, Zod Validation, Helmet, Rate Limiter, Multer + CSV Parser, `node-cron` Worker
- **Shared Package (`packages/ui`)**: Shared currency formatters, types, and design constants
- **Infrastructure**: `docker-compose.yml` (PostgreSQL 16 + API + Nginx Web)

## Key Features
1. **JWT Authentication & Demo Workspace**: Email/password registration, bcrypt hashing, profile base-currency switching, and 1-click pre-seeded demo account (`demo@spendwise.app` / `Demo@1234`).
2. **Multi-Input Ingestion**:
   - Manual transactions with live auto-categorization suggestions
   - Bank CSV statement importer with column normalization & duplicate detection
   - Receipt OCR Scanner extracting merchant, date, line items, GST/tax, and total
3. **Hybrid Auto-Categorization**: Custom user keyword rules + built-in merchant heuristics + Naive-Bayes historical token similarity.
4. **Multi-Currency FX Engine**: Supports INR, USD, EUR, GBP, AED, SGD, JPY with base currency conversion and an interactive FX converter.
5. **Budgets, Velocity & Alerts**: Monthly/weekly category & overall caps, projected end-of-period spend, and 80%/100% notification alerts.
6. **Recurring Automation**: Daily `node-cron` scheduler + manual "Run Due Rules Now" trigger.
7. **Cashflow Analytics & Export**: 6-month cashflow area chart, category breakdown donut, smart spend insights, and 1-click CSV export.

## Quick Start (Local)
```powershell
.\setup-local.ps1
.\start-local.ps1
```
- Web App: `http://localhost:5173`
- API Health: `http://localhost:3001/health`

## Quick Start (Docker)
```bash
docker compose up --build -d
```

## Running Tests
```bash
npm run test:api
npm run test:web
```
