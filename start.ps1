# Start everything for local development: MongoDB, backend, frontend and the live simulator.
#
#   .\start.ps1             # first run sets up .venv, .env, model and demo data automatically
#   .\start.ps1 -Reseed     # wipe and reload the demo data
#   .\start.ps1 -NoLive     # don't start the live home-unit simulator
#
# Each service opens in its own PowerShell window; close a window to stop that service.

param([switch]$Reseed, [switch]$NoLive)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
$py = Join-Path $PSScriptRoot ".venv\Scripts\python.exe"

# 1. MongoDB (skipped when MONGODB_URI in .env points somewhere other than localhost)
$usesAtlas = (Test-Path .env) -and (Select-String -Path .env -Pattern '^MONGODB_URI=mongodb\+srv://' -Quiet)
if (-not $usesAtlas) {
    $svc = Get-Service -Name MongoDB -ErrorAction SilentlyContinue
    if ($svc -and $svc.Status -ne 'Running') {
        Write-Host "Starting MongoDB service..."
        try { Start-Service MongoDB } catch { Write-Warning "Could not start the MongoDB service (try an admin PowerShell)." }
    } elseif (-not $svc) {
        $mongod = Get-Command mongod -ErrorAction SilentlyContinue
        if ($mongod) {
            New-Item -ItemType Directory -Force -Path data\db | Out-Null
            Start-Process $mongod.Source -ArgumentList "--dbpath", (Resolve-Path data\db) -WindowStyle Minimized
        } else {
            Write-Warning "MongoDB not found. Install MongoDB Community Server, or set MONGODB_URI in .env to an Atlas URI."
        }
    }
}

# 2. Python environment
if (-not (Test-Path $py)) {
    Write-Host "Creating .venv and installing Python packages..."
    py -3 -m venv .venv
    & $py -m pip install -q -r requirements.txt
}

# 3. .env with generated secrets (never printed)
if (-not (Test-Path .env)) {
    & $py -c "import secrets,pathlib; t=pathlib.Path('.env.example').read_text(); t=t.replace('JWT_SECRET=\n','JWT_SECRET='+secrets.token_urlsafe(48)+'\n').replace('DEVICE_KEY_SECRET=\n','DEVICE_KEY_SECRET='+secrets.token_urlsafe(48)+'\n'); pathlib.Path('.env').write_text(t)"
    Write-Host "Created .env with fresh secrets. Add optional API keys there if you have them."
}

# 4. Model (trained on simulated data) and demo data
if (-not (Test-Path model\artifacts\flag_model.joblib)) {
    Write-Host "Training the model on simulated data..."
    & $py -m simulator.export --elders 200 --weeks 26 --out simulator/output
    & $py -m model.train | Out-Null
}
if ($Reseed -or -not (Test-Path simulator\output\demo_state.json)) {
    & $py backend\scripts\seed.py
}

# 5. Frontend packages
if (-not (Test-Path frontend\node_modules)) {
    Write-Host "Installing frontend packages..."
    npm --prefix frontend install --no-fund --no-audit
}

# 6. Start services
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$PSScriptRoot'; & '$py' -m uvicorn app.main:app --app-dir backend --port 8000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$PSScriptRoot'; npm --prefix frontend run dev"
if (-not $NoLive) {
    Start-Sleep -Seconds 4
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$PSScriptRoot'; & '$py' -m simulator.live"
}

Write-Host ""
Write-Host "Backend   http://localhost:8000   (API docs: /docs)"
Write-Host "Frontend  http://localhost:5173"
Write-Host "Demo logins: see README.md"
