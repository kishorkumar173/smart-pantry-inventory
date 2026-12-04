$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "==> 1/4 Setting up FastAPI Ingest virtual environment..." -ForegroundColor Cyan
$ingestDir = Join-Path $root "apps\ingest"
$venvDir = Join-Path $ingestDir ".venv"
if (-not (Test-Path $venvDir)) {
    python -m venv $venvDir
}
& (Join-Path $venvDir "Scripts\pip.exe") install -r (Join-Path $ingestDir "requirements.txt")

Write-Host "==> 2/4 Installing NestJS API dependencies & initializing local database..." -ForegroundColor Cyan
$apiDir = Join-Path $root "apps\api"
Push-Location $apiDir
npm install
npx prisma generate --schema=prisma/schema.local.prisma
npx prisma db push --schema=prisma/schema.local.prisma --accept-data-loss
npx ts-node prisma/seed.ts
npm run build
Pop-Location

Write-Host "==> 3/4 Installing Next.js PWA dependencies & building production bundle..." -ForegroundColor Cyan
$webDir = Join-Path $root "apps\web"
Push-Location $webDir
npm install
npm run build
Pop-Location

Write-Host "==> 4/4 Setup complete! Run .\start-local.ps1 to launch all services." -ForegroundColor Green
