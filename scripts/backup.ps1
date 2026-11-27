$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $projectRoot
try {
  $backupDirectory = Join-Path $projectRoot 'backups'
  New-Item -ItemType Directory -Force -Path $backupDirectory | Out-Null
  $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
  $backupPath = Join-Path $backupDirectory "foodorder-$stamp.dump"
  docker compose exec -T database pg_dump -U foodorder -d foodorder -Fc -f /tmp/foodorder-backup.dump
  if ($LASTEXITCODE -ne 0) { throw 'pg_dump failed' }
  docker compose cp database:/tmp/foodorder-backup.dump $backupPath
  if ($LASTEXITCODE -ne 0) { throw 'Backup copy failed' }
  docker compose exec -T database pg_restore --list /tmp/foodorder-backup.dump | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Backup archive verification failed' }
  docker compose exec -T database rm /tmp/foodorder-backup.dump
  Write-Host "Verified backup: $backupPath"
} finally { Pop-Location }
