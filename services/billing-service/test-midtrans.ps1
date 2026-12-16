$ErrorActionPreference = 'Stop'
$previous = $env:MIDTRANS_SERVER_KEY
$secret = Read-Host 'Tempel Server Key Sandbox (tersembunyi), lalu tekan Enter' -AsSecureString
try {
  $env:MIDTRANS_SERVER_KEY = [System.Net.NetworkCredential]::new('', $secret).Password.Trim()
  node "$PSScriptRoot/scripts/test-midtrans.js"
  if ($LASTEXITCODE -ne 0) { throw 'Tes Sandbox belum berhasil.' }
} finally {
  [Environment]::SetEnvironmentVariable('MIDTRANS_SERVER_KEY', $previous, 'Process')
  $secret.Dispose()
}
