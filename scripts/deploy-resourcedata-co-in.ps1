# Deploys the web app to https://resourcedata.co.in (CloudPanel VPS, site user "resourcedata", pm2 app "resourcedata", port 3002).
# 1. builds here with no base path, 2. applies database migrations on the server, 3. uploads the app,
# 4. swaps ~/resourcedata/app (previous version kept in app-old), restarts pm2 and checks /api/health,
#    putting the previous version back if the check fails.
# The server's settings live in ~/resourcedata/.env and are never touched by this script.
#
#   powershell -ExecutionPolicy Bypass -File scripts\deploy-resourcedata-co-in.ps1            # build + deploy
#   powershell -ExecutionPolicy Bypass -File scripts\deploy-resourcedata-co-in.ps1 -SkipBuild # deploy the last build
param([switch]$SkipBuild, [switch]$MigrateOnly)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Key = Join-Path $env:USERPROFILE ".ssh\resourcedata_prod_ed25519"
$HostName = "resourcedata@resourcedata.co.in"
$Ssh = @("-i", $Key, "-o", "IdentitiesOnly=yes", "-o", "BatchMode=yes")
$Archive = Join-Path $env:TEMP "resourcedata-co-in.tgz"
$Tools = Join-Path $env:TEMP "resourcedata-co-in-db-tools.tgz"
# PowerShell would otherwise prepend a byte-order mark to what it pipes into ssh (bash then skips line 1).
$OutputEncoding = New-Object System.Text.UTF8Encoding $false
function Invoke-Remote([string]$Script) {
  # PowerShell 5.1 turns line endings into CRLF when piping to a native program; strip the CRs on the server.
  ($Script -replace "`r", "") | ssh @Ssh $HostName "sed -e '1s/^\xEF\xBB\xBF//' -e 's/\r$//' | bash -se"
  if ($LASTEXITCODE -ne 0) { throw "Remote step failed" }
}

Set-Location $Root

Write-Host "1/4 Applying database migrations on the server..."
$Stage = Join-Path $env:TEMP "resourcedata-co-in-db-tools"
if (Test-Path $Stage) { Remove-Item -Recurse -Force $Stage }
New-Item -ItemType Directory -Force (Join-Path $Stage "prisma") | Out-Null
Copy-Item (Join-Path $Root "packages\db\prisma\schema.prisma") (Join-Path $Stage "prisma")
Copy-Item -Recurse (Join-Path $Root "packages\db\prisma\migrations") (Join-Path $Stage "prisma\migrations")
Copy-Item (Join-Path $Root "deploy\resourcedata-co-in\prisma.config.ts") $Stage
'{ "private": true, "type": "module", "dependencies": { "prisma": "7.10.1", "dotenv": "^17.2.3" } }' | Set-Content -Encoding ascii (Join-Path $Stage "package.json")
tar -czf $Tools -C $Stage .
if ($LASTEXITCODE -ne 0) { throw "Packaging the migrations failed" }
scp @Ssh -q $Tools "${HostName}:~/resourcedata/db-tools.tgz"
if ($LASTEXITCODE -ne 0) { throw "Upload failed" }
Invoke-Remote @'
set -e
source ~/.nvm/nvm.sh >/dev/null
cd ~/resourcedata
grep -q 'DB_PASSWORD@' .env && { echo "Fill in the database details in ~/resourcedata/.env first"; exit 1; }
mkdir -p db-tools && tar -xzf db-tools.tgz -C db-tools && rm db-tools.tgz
cd db-tools
[ -d node_modules/prisma ] || npm install --no-audit --no-fund --loglevel=error >/dev/null </dev/null
npx prisma migrate deploy </dev/null
'@
Remove-Item -Recurse -Force $Stage, $Tools -ErrorAction SilentlyContinue
if ($MigrateOnly) { Write-Host "Migrations applied."; exit 0 }

if (-not $SkipBuild) {
  Write-Host "2/4 Building (no base path)..."
  $env:NEXT_PUBLIC_BASE_PATH = ""; $env:NODE_ENV = "production"; $env:NEXT_TELEMETRY_DISABLED = "1"
  npm run build -w web
  if ($LASTEXITCODE -ne 0) { throw "Build failed" }
  Remove-Item Env:NEXT_PUBLIC_BASE_PATH, Env:NODE_ENV -ErrorAction SilentlyContinue
}

Write-Host "3/4 Packaging and uploading..."
$Standalone = Join-Path $Root "apps\web\.next\standalone"
$StaticDest = Join-Path $Standalone "apps\web\.next\static"
if (Test-Path $StaticDest) { Remove-Item -Recurse -Force $StaticDest }
Copy-Item -Recurse (Join-Path $Root "apps\web\.next\static") $StaticDest
$PublicDir = Join-Path $Root "apps\web\public"
if (Test-Path $PublicDir) { Copy-Item -Recurse -Force $PublicDir (Join-Path $Standalone "apps\web\public") }
$Sharp = Join-Path $Standalone "node_modules\@img\sharp-win32-x64"   # Windows-only binary; the app does not optimise images
if (Test-Path $Sharp) { Remove-Item -Recurse -Force $Sharp }
tar -czf $Archive -C $Standalone .
if ($LASTEXITCODE -ne 0) { throw "Packaging failed" }
scp @Ssh -q $Archive "${HostName}:~/resourcedata/app-new.tgz"
if ($LASTEXITCODE -ne 0) { throw "Upload failed" }
scp @Ssh -q (Join-Path $Root "deploy\resourcedata-co-in\ecosystem.config.cjs") "${HostName}:~/resourcedata/ecosystem.config.cjs"
if ($LASTEXITCODE -ne 0) { throw "Upload failed" }

Write-Host "4/4 Switching and restarting..."
Invoke-Remote @'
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
if pm2 describe resourcedata >/dev/null 2>&1 </dev/null; then pm2 restart resourcedata --update-env >/dev/null </dev/null; else pm2 start ecosystem.config.cjs >/dev/null </dev/null; fi
pm2 save >/dev/null </dev/null
for i in $(seq 1 40); do
  if curl -fsS -m 5 http://127.0.0.1:3002/api/health >/dev/null 2>&1; then echo "Healthy. Previous version kept in ~/resourcedata/app-old"; exit 0; fi
  sleep 1
done
echo "Health check failed; rolling back"
pm2 logs resourcedata --lines 30 --nostream || true
if [ -d app-old ]; then rm -rf app-bad; mv app app-bad; mv app-old app; pm2 restart resourcedata --update-env >/dev/null; fi
exit 1
'@
Remove-Item $Archive -ErrorAction SilentlyContinue
Write-Host "Done: https://resourcedata.co.in"
