# Deploys the web app to https://brtechnobizz.tech/resourcedata on the CloudPanel VPS (pm2 app "resourcedata", port 3000).
# Builds here, uploads one archive over SSH, swaps it into ~/resourcedata/app (previous version kept in app-old),
# restarts pm2 and checks /api/health. If the health check fails, the previous version is put back.
# The server's settings live in ~/resourcedata/.env and are never touched by this script.
#
#   powershell -ExecutionPolicy Bypass -File scripts\deploy-vps.ps1            # build + deploy
#   powershell -ExecutionPolicy Bypass -File scripts\deploy-vps.ps1 -SkipBuild # deploy the last build
param([switch]$SkipBuild)
$ErrorActionPreference = "Stop"
$BasePath = "/resourcedata"
$Root = Split-Path -Parent $PSScriptRoot
$Key = Join-Path $env:USERPROFILE ".ssh\resourcedata_deploy2_ed25519"
$HostName = "brtechnobizz@200.97.177.87"
$Ssh = @("-i", $Key, "-o", "IdentitiesOnly=yes", "-o", "BatchMode=yes")
$Archive = Join-Path $env:TEMP "resourcedata-vps.tgz"

Set-Location $Root
if (-not $SkipBuild) {
  Write-Host "1/4 Building with base path $BasePath..."
  $env:NEXT_PUBLIC_BASE_PATH = $BasePath; $env:NODE_ENV = "production"; $env:NEXT_TELEMETRY_DISABLED = "1"
  npm run build -w web
  if ($LASTEXITCODE -ne 0) { throw "Build failed" }
  Remove-Item Env:NEXT_PUBLIC_BASE_PATH, Env:NODE_ENV -ErrorAction SilentlyContinue
}

Write-Host "2/4 Packaging..."
$Standalone = Join-Path $Root "apps\web\.next\standalone"
$StaticDest = Join-Path $Standalone "apps\web\.next\static"
if (Test-Path $StaticDest) { Remove-Item -Recurse -Force $StaticDest }
Copy-Item -Recurse (Join-Path $Root "apps\web\.next\static") $StaticDest
$Sharp = Join-Path $Standalone "node_modules\@img\sharp-win32-x64"   # Windows-only binary; the app does not optimise images
if (Test-Path $Sharp) { Remove-Item -Recurse -Force $Sharp }
tar -czf $Archive -C $Standalone .
if ($LASTEXITCODE -ne 0) { throw "Packaging failed" }

Write-Host "3/4 Uploading..."
scp @Ssh -q $Archive "${HostName}:~/resourcedata/app-new.tgz"
if ($LASTEXITCODE -ne 0) { throw "Upload failed" }
scp @Ssh -q (Join-Path $Root "deploy\resourcedata-web\ecosystem.config.cjs") "${HostName}:~/resourcedata/ecosystem.config.cjs"
if ($LASTEXITCODE -ne 0) { throw "Upload failed" }

Write-Host "4/4 Switching and restarting..."
$Remote = @'
set -e
source ~/.nvm/nvm.sh >/dev/null
cd ~/resourcedata
rm -rf app-new && mkdir app-new && tar -xzf app-new.tgz -C app-new && rm app-new.tgz
# A Windows build leaves absolute symlinks (C:/...) for Turbopack's hashed externals; re-point them at the bundled node_modules.
( cd app-new/apps/web/.next/node_modules 2>/dev/null && find . -type l | while read -r l; do
    t=$(readlink "$l"); depth=$(echo "$l" | tr -cd '/' | wc -c)
    ln -sfn "$(printf '../%.0s' $(seq 1 $((depth + 3))))node_modules/${t##*/node_modules/}" "$l"
  done ) || true
rm -rf app-old; [ -d app ] && mv app app-old; mv app-new app
if pm2 describe resourcedata >/dev/null 2>&1; then pm2 restart resourcedata --update-env >/dev/null; else pm2 start ecosystem.config.cjs >/dev/null; fi
pm2 save >/dev/null
for i in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:3000/resourcedata/api/health >/dev/null 2>&1; then echo "healthy"; exit 0; fi
  sleep 1
done
echo "health check failed, rolling back"
if [ -d app-old ]; then rm -rf app-bad; mv app app-bad; mv app-old app; pm2 restart resourcedata --update-env >/dev/null; fi
exit 1
'@
$Remote = $Remote -replace "`r", ""
$Remote | ssh @Ssh $HostName "bash -s"
if ($LASTEXITCODE -ne 0) { throw "Deploy failed (previous version restored)" }
Write-Host "Done: https://brtechnobizz.tech/resourcedata"
