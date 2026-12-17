# Installs dependencies, builds agents-office, and registers the (additive, reversible) CLI hooks.
# Usage: powershell -ExecutionPolicy Bypass -File scripts\install.ps1 [-Only copilot|droid|gemini|codex] [-Url http://host:3333] [-Token T] [-NoHooks]
param(
  [ValidateSet('copilot', 'droid', 'gemini', 'codex')][string]$Only,
  [string]$Url,
  [string]$Token,
  [switch]$NoHooks
)
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw 'Node.js 22.12 or newer is required.'
}
if ([int](node -p "process.versions.node.split('.')[0]") -lt 22) {
  throw "Node.js 22.12 or newer is required (found $(node -v))."
}

npm ci
if ($LASTEXITCODE -ne 0) { throw 'npm ci failed' }
npm run build
if ($LASTEXITCODE -ne 0) { throw 'npm run build failed' }

if (-not $NoHooks) {
  $cliArgs = @('collector/cli.mjs', 'install')
  if ($Only) { $cliArgs += @('--only', $Only) }
  if ($Url) { $cliArgs += @('--url', $Url) }
  if ($Token) { $cliArgs += @('--token', $Token) }
  node @cliArgs
  if ($LASTEXITCODE -ne 0) { throw 'hook install failed' }
}

Write-Host ''
Write-Host 'Done. Start the dashboard with:  npm start'
Write-Host 'Then open http://localhost:3333 and start a Copilot CLI, Droid, Gemini CLI or Codex session.'
