$ErrorActionPreference = "Stop"
$backendRoot = Split-Path -Parent $PSScriptRoot

Push-Location $backendRoot
try {
    python -m alembic upgrade head
    if ($LASTEXITCODE -ne 0) {
        throw "Migrasi Alembic gagal dengan kode $LASTEXITCODE."
    }
}
finally {
    Pop-Location
}
