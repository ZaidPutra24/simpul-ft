$ErrorActionPreference = "Stop"
$backendRoot = Split-Path -Parent $PSScriptRoot

Push-Location $backendRoot
try {
    python -m uvicorn app.main:app --reload --no-access-log
    if ($LASTEXITCODE -ne 0) {
        throw "Uvicorn keluar dengan kode $LASTEXITCODE."
    }
}
finally {
    Pop-Location
}
