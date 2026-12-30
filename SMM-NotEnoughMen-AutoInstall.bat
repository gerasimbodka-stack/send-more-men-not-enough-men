@echo off
setlocal
title NOT ENOUGH MEN! - Auto-Installer
echo Downloading latest NOT ENOUGH MEN! mod from GitHub...
set "PS=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%PS%" set "PS=powershell.exe"
set "SMM_INSTALL_RESULT=0"
"%PS%" -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference='Stop';" ^
  "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12;" ^
  "$tmp=Join-Path ([IO.Path]::GetTempPath()) ('smm_nem_'+[guid]::NewGuid().ToString('N'));" ^
  "New-Item -ItemType Directory -Path $tmp | Out-Null;" ^
  "try {" ^
  "  $zip=Join-Path $tmp 'mod.zip';" ^
  "  $hdr=@{'User-Agent'='SMM-NotEnoughMen-Installer'};" ^
  "  Invoke-WebRequest -Uri 'https://github.com/gerasimbodka-stack/send-more-men-not-enough-men/archive/refs/heads/main.zip' -Headers $hdr -OutFile $zip -UseBasicParsing;" ^
  "  Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory($zip,$tmp);" ^
  "  $root=(Get-ChildItem -LiteralPath $tmp -Directory | Select-Object -First 1).FullName;" ^
  "  Write-Host '[OK] Downloaded and extracted latest NOT ENOUGH MEN! mod' -ForegroundColor Green;" ^
  "  & (Join-Path $root 'installer\patch_asar.ps1');" ^
  "  if ($LASTEXITCODE) { exit $LASTEXITCODE }" ^
  "} finally { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }"
set "SMM_INSTALL_RESULT=%ERRORLEVEL%"
if not "%SMM_INSTALL_RESULT%"=="0" (
  echo.
  echo [ERROR] Installation failed. See the error above.
  echo Releases: https://github.com/gerasimbodka-stack/send-more-men-not-enough-men/releases
)
echo.
pause
exit /b %SMM_INSTALL_RESULT%
