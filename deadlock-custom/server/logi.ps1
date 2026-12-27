# Собирает причину вылета в один текст без IP и номеров Steam и кладёт его в буфер обмена.
& {
  $ErrorActionPreference = 'SilentlyContinue'
  $root = if ($env:EVENT_DIR) { $env:EVENT_DIR } else { 'C:\event' }
  $report = @()

  $report += '== CPU, video, Windows'
  $report += Get-CimInstance Win32_Processor | ForEach-Object { "$($_.Name), $($_.NumberOfLogicalProcessors) threads" }
  $report += Get-CimInstance Win32_VideoController | ForEach-Object { "video: $($_.Name)" }
  $report += [Environment]::OSVersion.VersionString
  $report += "MediaFoundation: $(Test-Path "$env:windir\System32\mfplat.dll")"

  # 0xc000001d в журнале значит, что процессор не знает нужной команды.
  $report += '== Windows crash log'
  $filter = @{ LogName = 'Application'; ProviderName = 'Application Error', 'Windows Error Reporting', '.NET Runtime'; StartTime = (Get-Date).AddHours(-6) }
  $report += Get-WinEvent -FilterHashtable $filter -MaxEvents 12 | ForEach-Object { "$($_.TimeCreated.ToString('HH:mm:ss')) $($_.Message -replace '\s+', ' ')" }

  $logs = @("$env:LOCALAPPDATA\modlock\server.log")
  $logs += Get-ChildItem "$root\podarki-6x6\podarki" -Recurse -Filter server.log | ForEach-Object FullName
  foreach ($log in $logs) {
    if (-not (Test-Path $log)) { $report += "== no $log"; continue }
    $report += "== $log"
    $report += Get-Content $log -Tail 80 -Encoding UTF8
  }

  $report += '== Steam and dumps'
  $steam = (Get-ItemProperty 'HKCU:\Software\Valve\Steam').SteamPath
  if ($steam) {
    $report += "Deadlock: $(Test-Path "$steam\steamapps\common\Deadlock\game\bin\win64\engine2.dll")"
    $report += Get-ChildItem "$steam\steamapps\common\Deadlock\game\bin\win64\*.mdmp", "$steam\dumps\*.dmp" | Sort-Object LastWriteTime | Select-Object -Last 8 | ForEach-Object { "$($_.LastWriteTime.ToString('HH:mm:ss')) $($_.Name)" }
  } else { $report += 'Steam not found' }

  $text = ($report -join "`r`n") -replace '7656119\d{10}', '[steam]' -replace '\[?[UA]:1:\d+(:\d+)?\]?', '[steam]' -replace '\b\d{1,3}(\.\d{1,3}){3}\b', '[ip]'
  $file = Join-Path $root 'log.txt'
  [IO.File]::WriteAllText($file, $text, (New-Object Text.UTF8Encoding $true))
  Set-Clipboard $text
  Write-Host "Gotovo. Tekst uzhe skopirovan, vstav ego v chat (Ctrl+V). Fail: $file"
}
