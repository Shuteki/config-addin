$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  ConfigEngine V2 - Build & Publish" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "[Check] Verifying environment..." -ForegroundColor Yellow

$nodeVersion = $null
try { $nodeVersion = (node --version 2>&1) } catch { }
if (-not $nodeVersion) {
    Write-Host "[ERROR] Node.js is not installed or not in PATH." -ForegroundColor Red
    Write-Host "        Download from: https://nodejs.org/" -ForegroundColor Yellow
    Pause
    exit 1
}
Write-Host "  Node.js  $nodeVersion" -ForegroundColor Green

try { $null = Get-Command npm -ErrorAction Stop } catch {
    Write-Host "[ERROR] npm is not available." -ForegroundColor Red
    Pause
    exit 1
}
$npmVersion = npm --version
Write-Host "  npm      v$npmVersion" -ForegroundColor Green

$dotnetVersion = $null
try { $dotnetVersion = (dotnet --version 2>&1) } catch { }
if (-not $dotnetVersion) {
    Write-Host "[ERROR] .NET SDK is not installed or not in PATH." -ForegroundColor Red
    Write-Host "        Download from: https://dotnet.microsoft.com/download" -ForegroundColor Yellow
    Pause
    exit 1
}
Write-Host "  .NET SDK $dotnetVersion" -ForegroundColor Green
Write-Host ""

Write-Host "[1/5] Installing frontend dependencies..." -ForegroundColor Yellow
Set-Location ConfigAddin
npm install
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] npm install failed!" -ForegroundColor Red
    Pause
    exit 1
}
Write-Host "[2/5] Building frontend..." -ForegroundColor Yellow
npm run build
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] Frontend build failed!" -ForegroundColor Red
    Pause
    exit 1
}
Set-Location ..

Write-Host "[3/5] Publishing backend..." -ForegroundColor Yellow
Set-Location ConfigCore
dotnet publish -c Release -r win-x64 --self-contained true -o ..\publish
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] Backend publish failed!" -ForegroundColor Red
    Pause
    exit 1
}
Set-Location ..

Write-Host "[4/5] Copying frontend to publish\wwwroot..." -ForegroundColor Yellow
if (Test-Path "publish\wwwroot") { Remove-Item -Recurse -Force "publish\wwwroot" }
New-Item -ItemType Directory -Path "publish\wwwroot" -Force | Out-Null
Get-ChildItem -Path "ConfigAddin\dist\*" | Copy-Item -Recurse -Force -Destination "publish\wwwroot\"
if (-not (Test-Path "publish\wwwroot\assets")) {
    Write-Host "  [WARN] assets/ folder missing — creating empty one" -ForegroundColor Yellow
    New-Item -ItemType Directory -Path "publish\wwwroot\assets" -Force | Out-Null
}

Write-Host "[5/5] Copying startup scripts..." -ForegroundColor Yellow
if (-not (Test-Path "publish\scripts")) { New-Item -ItemType Directory -Path "publish\scripts" -Force | Out-Null }
Copy-Item -Force "scripts_model\main.ps1" "publish\scripts\"
Copy-Item -Force "scripts_model\start.bat" "publish\scripts\"
Copy-Item -Force "scripts_model\setup.bat" "publish\scripts\"
Copy-Item -Force "scripts_model\fix_cert.bat" "publish\scripts\"
Copy-Item -Force "scripts_model\diagnose.bat" "publish\scripts\"
Copy-Item -Force "scripts_model\deploy.bat" "publish\scripts\"
if (-not (Test-Path "publish\scripts\deploy_settings.ini")) {
    Copy-Item -Force "scripts_model\deploy_settings.ini" "publish\scripts\"
    Write-Host "  [NEW] deploy_settings.ini created in scripts\ — edit it with your Git/NAS path" -ForegroundColor Yellow
} else {
    Write-Host "  [KEEP] publish\scripts\deploy_settings.ini already exists, not overwritten" -ForegroundColor Green
}
Copy-Item -Force "ConfigCore\localhost.pfx" "publish\" -ErrorAction SilentlyContinue

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "  Publish complete! Output in publish\" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "Files:"
Write-Host "  publish\ConfigCore.exe"
Write-Host "  publish\wwwroot\           (frontend + manifest)"
Write-Host "  publish\appsettings.json"
Write-Host "  publish\scripts\           (startup scripts: start.bat, deploy.bat, etc.)"
Write-Host ""
Write-Host "Run publish\scripts\start.bat to launch, then open Excel and use the add-in." -ForegroundColor Yellow
Write-Host "  (start.bat will auto-deploy manifest.xml to NAS)" -ForegroundColor Yellow
Write-Host ""
Pause
exit 0
