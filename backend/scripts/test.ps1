$ErrorActionPreference = "Stop"
$backendRoot = Split-Path -Parent $PSScriptRoot

Push-Location $backendRoot
try {
    python -m pytest
    if ($LASTEXITCODE -ne 0) {
        throw "Pytest gagal dengan kode $LASTEXITCODE."
    }
}
finally {
    Pop-Location
}
