$ErrorActionPreference = 'Stop'
$settings = [Console]::In.ReadToEnd() | ConvertFrom-Json
foreach ($name in @('SUPERIOR_URL','SUPERIOR_HOME','SUPERIOR_TOKEN_CODEX','SUPERIOR_TOKEN_COPILOT')) {
  $value = $settings.$name
  if ($value) { [Environment]::SetEnvironmentVariable($name, [string]$value, 'User') }
}
