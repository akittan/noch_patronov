@echo off
chcp 65001 >nul
net session >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -Verb RunAs -FilePath '%~f0'"
  exit /b
)
set "SETUP_FILE=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:SETUP_FILE,[Text.Encoding]::UTF8); & ([ScriptBlock]::Create($t.Substring($t.LastIndexOf('#PS'+'START'))))"
pause
exit /b
#PSSTART
# Готовит арендованный Windows-сервер: Steam, Modlock, мод, бот, порт игры.
# Повторный запуск обновляет мод и бота, личные файлы не трогает.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = 'Tls12'
$root = if ($env:EVENT_DIR) { $env:EVENT_DIR } else { 'C:\event' }
$branch = 'claude/project-thread-evj4px'
$own = 'hosts.ts', 'settings.txt', 'points.txt'
$tmp = Join-Path ([IO.Path]::GetTempPath()) ('event-' + [guid]::NewGuid())
New-Item -ItemType Directory -Force -Path $root, $tmp | Out-Null

try {
  Write-Host '1. Скачиваю мод и бота'
  $zip = Join-Path $tmp 'mod.zip'
  Invoke-WebRequest -UseBasicParsing -OutFile $zip "https://codeload.github.com/akittan/noch_patronov/zip/refs/heads/$branch"
  Expand-Archive -Path $zip -DestinationPath $tmp
  $source = (Get-ChildItem -Path $tmp -Directory | Select-Object -First 1).FullName
  $source = Join-Path $source 'deadlock-custom'
  foreach ($file in Get-ChildItem -Path $source -Recurse -File) {
    $target = Join-Path $root $file.FullName.Substring($source.Length + 1)
    if (($own -contains $file.Name) -and (Test-Path $target)) { continue }
    New-Item -ItemType Directory -Force -Path (Split-Path $target) | Out-Null
    Copy-Item -Force $file.FullName $target
  }
  $bot = Join-Path $root 'bot-golosovanie'
  $settings = Join-Path $bot 'settings.txt'
  if (-not (Test-Path $settings)) { Copy-Item (Join-Path $bot 'settings.example.txt') $settings }

  Write-Host '2. Скачиваю Node.js для бота'
  $node = Join-Path $bot 'node.exe'
  if (-not (Test-Path $node)) {
    $base = 'https://nodejs.org/dist/latest-v22.x'
    $new = Join-Path $tmp 'node.exe'
    Invoke-WebRequest -UseBasicParsing -OutFile $new "$base/win-x64/node.exe"
    $sums = (Invoke-WebRequest -UseBasicParsing "$base/SHASUMS256.txt").Content
    if ($sums -is [byte[]]) { $sums = [Text.Encoding]::ASCII.GetString($sums) }
    $line = $sums -split "`n" | Where-Object { $_ -match 'win-x64/node\.exe\s*$' }
    if (($line -split '\s+')[0] -ne (Get-FileHash $new -Algorithm SHA256).Hash) { throw 'node.exe скачался с ошибкой, запусти файл ещё раз' }
    Move-Item $new $node
  }

  Set-Content -Encoding ascii -Path (Join-Path $root 'start-server.cmd') -Value @(
    '@echo off'
    'set "PATH=%PATH%;%LOCALAPPDATA%\Programs\modlock"'
    'cd /d "%~dp0podarki-6x6\podarki"'
    'modlock play --no-game --ui-port 0'
    'pause'
  )
  if ($env:EVENT_FILES_ONLY) { return }

  Write-Host '3. Ставлю Modlock'
  $env:MODLOCK_VERSION = 'v0.1.163'
  Invoke-Expression (Invoke-WebRequest -UseBasicParsing 'https://raw.githubusercontent.com/paralin/modlock/master/install.ps1').Content

  Write-Host '4. Открываю порт игры 27067 (UDP)'
  if (-not (Get-NetFirewallRule -DisplayName 'Deadlock event' -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName 'Deadlock event' -Direction Inbound -Protocol UDP -LocalPort 27067 -Action Allow | Out-Null
  }

  Write-Host '5. Видеокомпоненты Windows и Steam'
  if (Get-Command Install-WindowsFeature -ErrorAction SilentlyContinue) {
    $feature = Install-WindowsFeature Server-Media-Foundation
    if ("$($feature.RestartNeeded)" -eq 'Yes') { Write-Host 'После установки Deadlock перезагрузи сервер.' }
  }
  if (-not (Get-ItemProperty 'HKCU:\Software\Valve\Steam' -ErrorAction SilentlyContinue)) {
    $steam = Join-Path $root 'SteamSetup.exe'
    Invoke-WebRequest -UseBasicParsing -OutFile $steam 'https://cdn.cloudflare.steamstatic.com/client/installer/SteamSetup.exe'
    if ((Get-AuthenticodeSignature $steam).Status -ne 'Valid') { throw 'Установщик Steam не прошёл проверку подписи' }
    Start-Process $steam
  }
  Write-Host "Готово. Всё лежит в $root"
} catch {
  Write-Host "Не вышло: $_" -ForegroundColor Red
} finally {
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $tmp
}
