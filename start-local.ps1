$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

Write-Host "==> Starting SpendWise API (http://localhost:3001) & Web PWA (http://localhost:5173)..." -ForegroundColor Cyan

$apiProc = Start-Process -FilePath "npm.cmd" -ArgumentList "--prefix", "apps/api", "run", "dev" -PassThru -NoNewWindow
$webProc = Start-Process -FilePath "npm.cmd" -ArgumentList "--prefix", "apps/web", "run", "dev" -PassThru -NoNewWindow

Write-Host "API PID: $($apiProc.Id) | Web PID: $($webProc.Id)" -ForegroundColor Green
Write-Host "Press Ctrl+C to stop both services." -ForegroundColor Yellow

try {
    Wait-Process -Id $apiProc.Id, $webProc.Id
} finally {
    if (!$apiProc.HasExited) { Stop-Process -Id $apiProc.Id -Force -ErrorAction SilentlyContinue }
    if (!$webProc.HasExited) { Stop-Process -Id $webProc.Id -Force -ErrorAction SilentlyContinue }
}
