#Requires -RunAsAdministrator
$ErrorActionPreference = 'Stop'
$adapter = @(Get-NetAdapter | Where-Object { $_.Name -eq 'Wi-Fi' -and $_.Status -eq 'Up' })
if ($adapter.Count -ne 1) { throw 'Expected one active Wi-Fi adapter; no settings changed.' }
$current = Get-DnsClientServerAddress -InterfaceIndex $adapter[0].ifIndex -AddressFamily IPv4
$backup = Join-Path $PSScriptRoot '..\..\.tmp\dns-before.json'
New-Item -ItemType Directory -Path (Split-Path $backup) -Force | Out-Null
$current | Select-Object InterfaceAlias,InterfaceIndex,ServerAddresses | ConvertTo-Json | Set-Content -LiteralPath $backup -Encoding UTF8
Set-DnsClientServerAddress -InterfaceIndex $adapter[0].ifIndex -ServerAddresses @('1.1.1.1','1.0.0.1')
Clear-DnsClientCache
$answer = Resolve-DnsName vais-six.vercel.app -Type A -DnsOnly
if (-not ($answer | Where-Object IPAddress)) { throw 'DNS settings changed but verification did not return an address. See the backup in .tmp.' }
Write-Host 'DNS repaired and vais-six.vercel.app resolves. Reload the site in Chrome.'
Write-Host ('To return Wi-Fi to automatic DNS: Set-DnsClientServerAddress -InterfaceIndex ' + $adapter[0].ifIndex + ' -ResetServerAddresses')
