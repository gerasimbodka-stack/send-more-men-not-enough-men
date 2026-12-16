# Starts the game and puts the mod back first if a game update removed it.
# Steam > SEND MORE MEN > Properties > Launch options:  "<this folder>\SMM-Launch.bat" %command%
# Only one of these script mods can be active at a time.
$ErrorActionPreference = 'Stop'
if (-not $args.Count -or -not (Split-Path -Leaf $args[0]).EndsWith('.exe')) {
  Write-Host 'Add this to the Steam launch options: "<mod folder>\SMM-Launch.bat" %command%'
  Read-Host 'Press Enter to close'
  exit 1
}
$exe = [string]$args[0]
$rest = @($args | Select-Object -Skip 1)
$gameDir = Split-Path -Parent $exe
$asar = Join-Path $gameDir 'resources\app.asar'
$repo = Split-Path -Parent $PSScriptRoot
# remembers what this mod's patched archive looks like: an update or another mod changes it
$stampDir = Join-Path $env:LOCALAPPDATA 'SMM-Mods'
$stamp = Join-Path $stampDir ((Split-Path -Leaf $repo) + '.sha256')

try {
  $now = (Get-FileHash -LiteralPath $asar -Algorithm SHA256).Hash
  $known = if (Test-Path -LiteralPath $stamp) { (Get-Content -LiteralPath $stamp -TotalCount 1) } else { '' }
  if ($now -ne $known) {
    Write-Host 'The game files changed. Installing the mod again...'
    & "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'patch_asar.ps1') -GameDir $gameDir
    if ($LASTEXITCODE) { throw 'The installer could not patch this game version.' }
    New-Item -ItemType Directory -Path $stampDir -Force | Out-Null
    Set-Content -LiteralPath $stamp -Value (Get-FileHash -LiteralPath $asar -Algorithm SHA256).Hash
  }
} catch {
  Write-Host ('[WARN] ' + $_.Exception.Message) -ForegroundColor Yellow
  Write-Host 'The game will start without the mod. Check GitHub for a mod update.' -ForegroundColor Yellow
  Start-Sleep -Seconds 10
}

if ($env:SMM_NO_START) { exit 0 }
if ($rest.Count) { Start-Process -FilePath $exe -ArgumentList $rest -WorkingDirectory $gameDir }
else { Start-Process -FilePath $exe -WorkingDirectory $gameDir }
