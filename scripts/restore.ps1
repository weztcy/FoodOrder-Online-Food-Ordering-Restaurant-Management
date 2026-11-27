[CmdletBinding(SupportsShouldProcess, ConfirmImpact = 'High')]
param([Parameter(Mandatory = $true)][string]$BackupFile)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$resolvedBackup = (Resolve-Path -LiteralPath $BackupFile).Path
if (-not $PSCmdlet.ShouldProcess('foodorder PostgreSQL database', "Replace data from $resolvedBackup")) { return }
Push-Location -LiteralPath $projectRoot
try {
  docker compose stop frontend backend worker
  if ($LASTEXITCODE -ne 0) { throw 'Could not stop application services' }
  docker compose cp $resolvedBackup database:/tmp/foodorder-restore.dump
  if ($LASTEXITCODE -ne 0) { throw 'Could not copy backup' }
  docker compose exec -T database pg_restore -U foodorder -d foodorder --clean --if-exists --no-owner --single-transaction /tmp/foodorder-restore.dump
  if ($LASTEXITCODE -ne 0) { throw 'Restore failed. Application remains stopped; inspect the error before continuing.' }
  docker compose exec -T database rm /tmp/foodorder-restore.dump
  docker compose exec -T redis redis-cli EVAL "local k=redis.call('KEYS','foodorder:*');for _,v in ipairs(k) do redis.call('DEL',v) end;return #k" 0
  docker compose start backend worker frontend
  if ($LASTEXITCODE -ne 0) { throw 'Database restored but application start failed' }
  Write-Host 'Restore completed. Check health and sign in again.'
} finally { Pop-Location }
