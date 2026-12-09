param(
  [Parameter(Mandatory = $true)]
  [string]$Destination
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$destinationPath = [System.IO.Path]::GetFullPath($Destination)
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$dumpName = "database-$timestamp.dump"
$containerDump = "/tmp/po-builder-backup-$timestamp.dump"

New-Item -ItemType Directory -Force -Path $destinationPath | Out-Null
Push-Location $repoRoot
try {
  $dumpCommand = 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom > ' + $containerDump
  & docker compose exec -T postgres sh -c $dumpCommand
  if ($LASTEXITCODE -ne 0) { throw 'pg_dump failed.' }

  & docker compose cp "postgres:$containerDump" (Join-Path $destinationPath $dumpName)
  if ($LASTEXITCODE -ne 0) { throw 'Could not copy the database dump from the PostgreSQL container.' }

  & docker compose exec -T postgres rm -f $containerDump
  if ($LASTEXITCODE -ne 0) { throw 'Could not remove the temporary database dump.' }

  $uploadDestination = Join-Path $destinationPath "uploads-$timestamp"
  & docker compose cp server:/app/server/uploads $uploadDestination
  if ($LASTEXITCODE -ne 0) { throw 'Could not copy the uploads volume.' }

  Write-Output "Backup created: $dumpName and uploads-$timestamp"
}
finally {
  Pop-Location
}
