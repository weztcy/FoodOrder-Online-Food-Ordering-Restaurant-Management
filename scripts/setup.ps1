$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$envPath = Join-Path $projectRoot '.env'
if (Test-Path -LiteralPath $envPath) { Write-Host '.env already exists; preserved.'; exit 0 }
function New-Secret {
  $bytes = [byte[]]::new(32)
  $generator = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $generator.GetBytes($bytes) } finally { $generator.Dispose() }
  return [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
}
$lines = @("DB_PASSWORD=$(New-Secret)", 'DEMO_PASSWORD=FoodOrder123!', "PAYMENT_WEBHOOK_SECRET=$(New-Secret)", 'PAYMENT_SANDBOX=true', 'SEED_DEMO=true', 'PUBLIC_URL=http://localhost:4280', 'SECURE_COOKIE=false')
[IO.File]::WriteAllLines($envPath, $lines)
Write-Host 'Local .env generated. Start with: docker compose up -d --build'
