param([switch]$Offline,[switch]$GantiToken,[switch]$Midtrans,[switch]$SlipGaji,[int]$PortDatabase=55432)
$ErrorActionPreference='Stop'
if ($Offline -and $Midtrans) { throw 'Pilih salah satu mode pengujian.' }
$names='POSTGRES_HOST','POSTGRES_PORT','TELEGRAM_BOT_TOKEN','DATABASE_URL','MIDTRANS_SERVER_KEY'
# Ctrl+V di input tersembunyi bisa terbaca satu karakter; ambil dari clipboard bila itu terjadi.
function Resolve-ServerKey([string]$Typed) {
  # Buang karakter kendali dan tak terlihat yang ikut tersalin. Keabsahan key dinilai Midtrans.
  $key=$Typed -replace '[\p{C}\s]',''
  if ($key.Length -lt 20) { $key="$(Get-Clipboard -Raw)" -replace '[\p{C}\s]','' }
  if ($key -match 'hubungkan_') { throw 'Yang tertempel adalah kode Telegram. Salin Server Key lalu jalankan ulang.' }
  if ($key -match 'Mid-client-') { throw 'Yang tertempel adalah Client Key. Salin Server Key lalu jalankan ulang.' }
  if ($key.Length -lt 20) { throw "Server Key terlalu pendek ($($key.Length) karakter). Salin secara utuh lalu jalankan ulang." }
  if ($key -match '[^\x21-\x7E]') { throw 'Server Key memuat karakter yang tidak dikenal. Salin ulang langsung dari Midtrans.' }
  $key
}
$serverKey=$null
$midtransKey=$null
$before=@{}
foreach ($name in $names) { $before[$name]=[Environment]::GetEnvironmentVariable($name) }
try {
  $env:POSTGRES_HOST='127.0.0.1'
  $env:POSTGRES_PORT="$PortDatabase"
  $env:DATABASE_URL=''
  $env:MIDTRANS_SERVER_KEY=$null
  if ($Midtrans) {
    # Diminta sebelum pemasangan agar clipboard tidak tertimpa kode Telegram.
    $serverKey=Read-Host 'Salin Server Key Midtrans Sandbox, tempel di sini (tersembunyi), lalu tekan Enter' -AsSecureString
    $midtransKey=Resolve-ServerKey ([System.Net.NetworkCredential]::new('', $serverKey).Password)
    Write-Host 'Server Key terbaca.'
  }
  $mode='offline'
  if (-not $Offline) {
    $mode='pair'
    $folder=Join-Path $env:LOCALAPPDATA 'Arkela'
    $file=Join-Path $folder 'telegram.dpapi'
    if ((Test-Path -LiteralPath $file) -and -not $GantiToken) {
      $secret=Get-Content -LiteralPath $file | ConvertTo-SecureString
    } else {
      $secret=Read-Host 'Tempel token BotFather untuk disimpan terenkripsi di akun Windows ini' -AsSecureString
    }
    $env:TELEGRAM_BOT_TOKEN=[System.Net.NetworkCredential]::new('', $secret).Password.Trim()
  }
  $scope=if ($SlipGaji) {'all'} else {'billing'}
  $pair=node "$PSScriptRoot/scripts/demo-telegram.js" $mode $scope
  if ($LASTEXITCODE -ne 0) { throw 'Gagal menyiapkan demo.' }
  $tenant,$family,$tutor=($pair | Select-Object -Last 1) -split ' '
  if (-not $Offline) {
    New-Item -ItemType Directory -Path $folder -Force | Out-Null
    $secret | ConvertFrom-SecureString | Set-Content -LiteralPath $file -Encoding ascii
  }
  $env:TELEGRAM_BOT_TOKEN=$null
  if ($Midtrans) {
    $env:MIDTRANS_SERVER_KEY=$midtransKey
    node "$PSScriptRoot/../billing-service/scripts/demo-invoice.js" $tenant $family --sandbox
    $env:MIDTRANS_SERVER_KEY=$null
  } else {
    node "$PSScriptRoot/../billing-service/scripts/demo-invoice.js" $tenant $family
  }
  if ($LASTEXITCODE -ne 0) { throw 'Pembuatan invoice demo gagal.' }
  if ($SlipGaji) {
    node "$PSScriptRoot/../payroll-service/scripts/demo-payroll.js" $tenant $tutor
    if ($LASTEXITCODE -ne 0) { throw 'Pembuatan slip demo gagal.' }
  }
  node "$PSScriptRoot/scripts/demo-telegram.js" check $tenant $scope
  if ($LASTEXITCODE -ne 0) { throw 'Cek hasil pengiriman.' }
} finally {
  foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name,$before[$name],'Process') }
  if ($secret) { $secret.Dispose() }
  if ($serverKey) { $serverKey.Dispose() }
}
