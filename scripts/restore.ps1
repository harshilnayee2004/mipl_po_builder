param(
  [Parameter(Mandatory = $true)]
  [string]$BackupDirectory,
  [switch]$ConfirmRestore
)

$ErrorActionPreference = 'Stop'
if (-not $ConfirmRestore) {
  throw 'Restore refused. Re-run with -ConfirmRestore after verifying the backup and target database.'
}

$repoRoot = Split-Path -Parent $PSScriptRoot
$backupPath = (Resolve-Path -LiteralPath $BackupDirectory).Path
$dumpFiles = @(Get-ChildItem -LiteralPath $backupPath -Filter 'database-*.dump' -File | Sort-Object Name -Descending)
$uploadDirectories = @(Get-ChildItem -LiteralPath $backupPath -Directory -Filter 'uploads-*' | Sort-Object Name -Descending)
if ($dumpFiles.Count -eq 0 -or $uploadDirectories.Count -eq 0) {
  throw 'Backup directory must contain a database-*.dump file and a matching uploads-* directory.'
}

$dumpFile = $dumpFiles[0]
$timestamp = $dumpFile.BaseName.Substring('database-'.Length)
$uploadDirectory = Join-Path $backupPath "uploads-$timestamp"
if (-not (Test-Path -LiteralPath $uploadDirectory -PathType Container)) {
  throw "Matching uploads directory not found: uploads-$timestamp"
}

$containerDump = "/tmp/po-builder-restore-$timestamp.dump"
$containerUploads = "/tmp/po-builder-uploads-restore-$timestamp"
Push-Location $repoRoot
try {
  & docker compose cp $dumpFile.FullName "postgres:$containerDump"
  if ($LASTEXITCODE -ne 0) { throw 'Could not copy the database dump into the PostgreSQL container.' }

  & docker compose cp $uploadDirectory "server:$containerUploads"
  if ($LASTEXITCODE -ne 0) { throw 'Could not stage the uploads backup in the server container.' }

  & docker compose stop server
  if ($LASTEXITCODE -ne 0) { throw 'Could not stop the server before restore.' }

  $restoreCommand = 'pg_restore --clean --if-exists --no-owner --no-privileges -U "$POSTGRES_USER" -d "$POSTGRES_DB" ' + $containerDump
  & docker compose exec -T postgres sh -c $restoreCommand
  if ($LASTEXITCODE -ne 0) { throw 'Database restore failed. The server remains stopped.' }

  $uploadsCommand = "find /app/server/uploads -mindepth 1 -maxdepth 1 -exec rm -rf -- {} + && cp -a $containerUploads/. /app/server/uploads/"
  & docker compose exec -T server sh -c $uploadsCommand
  if ($LASTEXITCODE -ne 0) { throw 'Uploads restore failed. The server remains stopped.' }

  & docker compose exec -T postgres rm -f $containerDump
  & docker compose exec -T server rm -rf $containerUploads
  Write-Output 'Restore completed. Review the application, then start the server with docker compose up -d server.'
}
finally {
  Pop-Location
}
