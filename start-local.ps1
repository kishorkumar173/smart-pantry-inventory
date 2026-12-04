$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

$ingestDir = Join-Path $root "apps\ingest"
$apiDir = Join-Path $root "apps\api"
$webDir = Join-Path $root "apps\web"
$pythonExe = Join-Path $ingestDir ".venv\Scripts\python.exe"

Write-Host "Starting Smart Pantry & Grocery Manager..." -ForegroundColor Cyan

$ingestProc = Start-Process -FilePath $pythonExe -ArgumentList "-m uvicorn app:app --host 0.0.0.0 --port 8000" -WorkingDirectory $ingestDir -PassThru
$apiProc = Start-Process -FilePath "node" -ArgumentList "--env-file=.env dist/main.js" -WorkingDirectory $apiDir -PassThru
$webProc = Start-Process -FilePath "node" -ArgumentList "node_modules/next/dist/bin/next start -p 3000" -WorkingDirectory $webDir -PassThru

Write-Host ""
Write-Host "Services started:" -ForegroundColor Green
Write-Host "  - Web PWA : http://localhost:3000"
Write-Host "  - API     : http://localhost:3001"
Write-Host "  - Ingest  : http://localhost:8000/docs"
Write-Host ""
Write-Host "Demo Login: aarav@pantry.local / Password123!" -ForegroundColor Yellow
Write-Host "Press Enter to stop all services..."
Read-Host | Out-Null

foreach ($p in @($webProc, $apiProc, $ingestProc)) {
    if ($p -and -not $p.HasExited) {
        Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
    }
}
Write-Host "All services stopped." -ForegroundColor Cyan
