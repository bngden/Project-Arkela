$previous = $env:TELEGRAM_BOT_TOKEN
try {
  if (-not $previous) {
    $secret = Read-Host 'Tempel token dari BotFather (tersembunyi), lalu tekan Enter' -AsSecureString
    $env:TELEGRAM_BOT_TOKEN = [System.Net.NetworkCredential]::new('', $secret).Password.Trim()
  }
  node "$PSScriptRoot/scripts/test-telegram.js"
  if ($LASTEXITCODE -ne 0) { throw 'Tes Telegram belum berhasil.' }
} finally {
  $env:TELEGRAM_BOT_TOKEN = $previous
  if ($secret) { $secret.Dispose() }
}
