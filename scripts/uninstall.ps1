# Removes only the agents-office hook entries. Other hooks are left exactly as they were.
# Usage: powershell -ExecutionPolicy Bypass -File scripts\uninstall.ps1 [-Only copilot|droid|gemini|codex] [-Purge]
param(
  [ValidateSet('copilot', 'droid', 'gemini', 'codex')][string]$Only,
  [switch]$Purge
)
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')

$cliArgs = @('collector/cli.mjs', 'uninstall')
if ($Only) { $cliArgs += @('--only', $Only) }
node @cliArgs
if ($LASTEXITCODE -ne 0) { throw 'hook uninstall failed' }

if ($Purge) {
  $dataDir = if ($env:OFFICE_DATA_DIR) { $env:OFFICE_DATA_DIR } else { Join-Path $HOME '.agents-office' }
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $dataDir
  Write-Host "Removed $dataDir"
}
