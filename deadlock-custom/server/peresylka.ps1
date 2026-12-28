# Запасной путь: игра идёт на компьютере ведущей, этот сервер только пересылает к нему игроков.
& {
  $node = 'C:\event\bot-golosovanie\node.exe'
  if (-not (Test-Path $node)) { Write-Host "No $node. Run ustanovka.cmd first." -ForegroundColor Red; return }
  if (Get-Process modlock-host -ErrorAction SilentlyContinue) { Write-Host 'Close the start-server.cmd window first, then paste the line again.' -ForegroundColor Red; return }

  $address = (Read-Host 'Tailscale address of your computer (100.x.y.z)').Trim()
  if ($address -notmatch '^100(\.\d{1,3}){3}$') { Write-Host 'The address must look like 100.x.y.z' -ForegroundColor Red; return }
  if (-not (Test-Connection $address -Count 2 -Quiet)) { Write-Host 'No answer from that computer. Check that Tailscale is on and signed in to the same account on both.' -ForegroundColor Yellow }

  $relay = 'C:\event\relay.mjs'
  Invoke-WebRequest -UseBasicParsing -OutFile $relay 'https://raw.githubusercontent.com/akittan/noch_patronov/c4b21a4c021bf9d83e346dc0f83fd4f6004baef7/deadlock-custom/server/relay.mjs'
  [Console]::OutputEncoding = [Text.Encoding]::UTF8
  & $node $relay $address
}
