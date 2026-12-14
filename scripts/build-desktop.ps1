# Builds the Smriti Windows installer end to end.
#
#   powershell -File scripts/build-desktop.ps1              full pipeline
#   powershell -File scripts/build-desktop.ps1 -SkipBackend reuse last sidecar build
#
# Set SMRITI_PYTHON to a specific interpreter if `python` isn't the env you
# want bundled, e.g.:  $env:SMRITI_PYTHON = "C:\path\to\venv\Scripts\python.exe"
#
# Code signing (optional):
#   $env:SMRITI_SIGN_CERT   = path to .pfx certificate file
#   $env:SMRITI_SIGN_PASS   = password for the .pfx file
#   $env:SMRITI_SIGN_URL    = timestamp URL (default: http://timestamp.sectigo.com)
#
# Outputs:
#   backend/build-dist/smriti-backend/        PyInstaller sidecar (onedir)
#   frontend/src-tauri/resources/             staged payloads for the bundle
#   frontend/src-tauri/target/release/bundle/nsis/Smriti_0.1.0_x64-setup.exe
param(
    [switch]$SkipBackend,
    [switch]$SkipInstaller
)
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$py = if ($env:SMRITI_PYTHON) { $env:SMRITI_PYTHON } else { "python" }

if (-not $SkipBackend) {
    Write-Host "== [1/3] Backend deps + PyInstaller ==" -ForegroundColor Cyan
    & $py -m pip install -r "$root/backend/requirements.txt" pyinstaller
    Push-Location "$root/backend"
    & $py -m PyInstaller smriti-backend.spec --noconfirm --distpath build-dist
    Pop-Location
}
else {
    Write-Host "== [1/3] Skipped (reusing backend/build-dist) ==" -ForegroundColor Yellow
}

Write-Host "== [2/3] Staging src-tauri resources ==" -ForegroundColor Cyan
$res = "$root/frontend/src-tauri/resources"
if (Test-Path $res) { Remove-Item -Recurse -Force $res }
New-Item -ItemType Directory -Force $res | Out-Null
Copy-Item -Recurse -Force "$root/backend/build-dist/smriti-backend" "$res/backend"
# Never ship a stale user database / .env from a dev machine inside the installer.
Remove-Item -Recurse -Force "$res/backend/data" -ErrorAction SilentlyContinue
Remove-Item -Force "$res/backend/.env" -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force "$res/backend/__pycache__" -ErrorAction SilentlyContinue
Copy-Item -Recurse -Force "$root/extension" "$res/extension"

if (-not $SkipInstaller) {
    Write-Host "== [3/3] Tauri build (NSIS installer) ==" -ForegroundColor Cyan
    Push-Location "$root/frontend"
    npx tauri build
    Pop-Location

    $nsisDir = "$root/frontend/src-tauri/target/release/bundle/nsis/"
    $installer = Get-ChildItem "$nsisDir" -Filter "*-setup.exe" | Select-Object -First 1

    if ($installer) {
        Write-Host "== [4/4] Code signing ==" -ForegroundColor Cyan
        if ($env:SMRITI_SIGN_CERT -and $env:SMRITI_SIGN_PASS) {
            $timestampUrl = "http://timestamp.sectigo.com"
            if ($env:SMRITI_SIGN_URL) {
                $timestampUrl = $env:SMRITI_SIGN_URL
            }
            $certPath = $env:SMRITI_SIGN_CERT
            $certPass = $env:SMRITI_SIGN_PASS

            # Sign the NSIS installer
            Write-Host "  Signing installer: $($installer.FullName)"
            & signtool sign /fd "SHA256" /tr $timestampUrl /td "SHA256" /f $certPath /p $certPass "$($installer.FullName)"

            # Sign all backend sidecar executables
            $backendExes = Get-ChildItem "$res/backend" -Filter "*.exe" -Recurse
            foreach ($exe in $backendExes) {
                Write-Host "  Signing: $($exe.FullName)"
                & signtool sign /fd "SHA256" /tr $timestampUrl /td "SHA256" /f $certPath /p $certPass "$($exe.FullName)"
            }

            Write-Host "  Done - all binaries signed." -ForegroundColor Green
        }
        else {
            Write-Host "  Skipping code signing (set SMRITI_SIGN_CERT + SMRITI_SIGN_PASS env vars)." -ForegroundColor Yellow
        }

        Write-Host "Installer ready: $($installer.FullName)" -ForegroundColor Green
    }
}
