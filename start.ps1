# One-command local launcher for TicketForge (Windows PowerShell)
$ErrorActionPreference = "Stop"

Write-Host "1. Starting Postgres & Redis containers..." -ForegroundColor Cyan
Set-Location "d:\booking app"
docker compose up -d postgres redis

Write-Host "2. Ensuring Prisma Client is up to date..." -ForegroundColor Cyan
Set-Location "d:\booking app\backend"
npx prisma generate | Out-Null

Write-Host "3. Launching API, BullMQ Worker, and Frontend PWA..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location 'd:\booking app\backend'; npm run dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location 'd:\booking app\backend'; npm run worker"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location 'd:\booking app\frontend'; npm run dev"

Write-Host "TicketForge is starting! Open http://localhost:5173" -ForegroundColor Yellow
