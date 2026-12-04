# Deploys the web app to https://brtechnobizz.tech/resourcedata (Hostinger shared hosting, Node.js app on the domain).
# Builds here, uploads one archive over SSH to ~/resourcedata/app, keeps the previous version in ~/resourcedata/app-old.
# Hostinger runs deploy/brtechnobizz-launcher (uploaded once in hPanel), which loads ~/resourcedata/.env and starts
# this app. After a deploy, press Restart on the Node.js app in hPanel so the new version is loaded.
# The server's settings live in ~/resourcedata/.env and are never touched by this script. No pm2 / worker on this host.
#
#   powershell -ExecutionPolicy Bypass -File scripts\deploy-brtechnobizz.ps1
$ErrorActionPreference = "Stop"
$BasePath = "/resourcedata"
$Root = Split-Path -Parent $PSScriptRoot
$Key = Join-Path $env:USERPROFILE ".ssh\resourcedata_newserver_ed25519"
$HostName = "u375273201@82.25.120.96"
$Ssh = @("-i", $Key, "-o", "IdentitiesOnly=yes", "-o", "BatchMode=yes", "-P", "65002")
$Archive = Join-Path $env:TEMP "resourcedata-app.tgz"

Set-Location $Root
Write-Host "1/4 Building$(if ($BasePath) { " with base path $BasePath" } else { ' (no base path)' })..."
$env:NEXT_PUBLIC_BASE_PATH = $BasePath; $env:NODE_ENV = "production"; $env:NEXT_TELEMETRY_DISABLED = "1"
npm run build -w web
if ($LASTEXITCODE -ne 0) { throw "Build failed" }
Remove-Item Env:NEXT_PUBLIC_BASE_PATH, Env:NODE_ENV -ErrorAction SilentlyContinue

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

Write-Host "4/4 Swapping..."
$remote = @'
set -e
cd ~/resourcedata
rm -rf app-new && mkdir app-new && tar -xzf app-new.tgz -C app-new && rm app-new.tgz
test -f app-new/apps/web/server.js
rm -rf app-old && mv app app-old && mv app-new app
echo "Uploaded. Previous version kept in ~/resourcedata/app-old."
'@
# PowerShell would otherwise prepend a byte-order mark to what it pipes into ssh (bash then skips line 1).
$OutputEncoding = New-Object System.Text.UTF8Encoding $false
($remote -replace "`r", "") | ssh -i $Key -o IdentitiesOnly=yes -o BatchMode=yes -p 65002 $HostName "sed '1s/^\xEF\xBB\xBF//' | bash -se"
if ($LASTEXITCODE -ne 0) { throw "Deploy failed" }
Remove-Item $Archive -ErrorAction SilentlyContinue
Write-Host "Done. Now press Restart on the brtechnobizz.tech Node.js app in hPanel, then open https://brtechnobizz.tech/resourcedata"
