# Освобождает сервер игры от антивируса и фоновых задач. Только для арендованного сервера.
& {
  $ErrorActionPreference = 'Continue'
  $admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole('Administrators')
  if (-not $admin) { Write-Host 'Open PowerShell as administrator and paste the line again.' -ForegroundColor Red; return }

  # The antivirus checks every file the mod writes, and the game waits for it.
  $steam = (Get-ItemProperty 'HKCU:\Software\Valve\Steam' -ErrorAction SilentlyContinue).SteamPath
  $folders = @('C:\event', "$env:APPDATA\modlock", "$env:LOCALAPPDATA\modlock")
  if ($steam) { $folders += (($steam -replace '/', '\') + '\steamapps\common\Deadlock') }
  Add-MpPreference -ExclusionPath $folders -ExclusionProcess 'modlock.exe', 'modlock-host.exe'

  powercfg /setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c
  Stop-Service wuauserv -Force
  Get-Process steam, steamwebhelper, deadlock -ErrorAction SilentlyContinue | Stop-Process -Force

  $game = Get-Process modlock-host -ErrorAction SilentlyContinue
  if ($game) { $game | ForEach-Object { $_.PriorityClass = 'High' } } else { Write-Host 'The game server is not running. Start it and paste the line again.' -ForegroundColor Yellow }

  Write-Host '--- busiest programs, percent of one core'
  $before = @{}
  Get-Process | ForEach-Object { $before[$_.Id] = $_.CPU }
  Start-Sleep -Seconds 5
  Get-Process | Where-Object { $before.ContainsKey($_.Id) } |
    ForEach-Object { [pscustomobject]@{ Name = $_.Name; Percent = [math]::Round(($_.CPU - $before[$_.Id]) * 20) } } |
    Sort-Object Percent -Descending | Select-Object -First 5 | ForEach-Object { Write-Host "$($_.Percent)% $($_.Name)" }

  # The same sum on one core, to compare computers.
  $watch = [Diagnostics.Stopwatch]::StartNew()
  $x = 1.0
  for ($i = 0; $i -lt 3000000; $i++) { $x = $x * 1.0000001 + 0.5 }
  Write-Host "one core test: $($watch.ElapsedMilliseconds) ms"

  $priority = if ($game) { ($game | Select-Object -First 1).PriorityClass } else { 'none' }
  Write-Host "Gotovo. Priority: $priority"
}
