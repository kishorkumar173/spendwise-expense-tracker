$ErrorActionPreference = "Stop"

Write-Host "==> Setting up SpendWise Smart Expense Tracker Web App..." -ForegroundColor Cyan

if (!(Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
    Write-Host "Created .env from .env.example" -ForegroundColor Yellow
}

if (!(Test-Path "apps\api\.env")) {
    Copy-Item ".env.example" "apps\api\.env"
}

Write-Host "==> Installing API dependencies..." -ForegroundColor Cyan
npm --prefix apps/api install

Write-Host "==> Generating Prisma Client..." -ForegroundColor Cyan
npm --prefix apps/api run prisma:generate

Write-Host "==> Installing Web dependencies..." -ForegroundColor Cyan
npm --prefix apps/web install

Write-Host "`nSetup complete!" -ForegroundColor Green
Write-Host "Next steps:"
Write-Host "  1. Start all services locally: .\start-local.ps1"
Write-Host "  2. Or with Docker: docker compose up --build -d"
