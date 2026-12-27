@echo off
setlocal
cd /d "%~dp0"
echo ClipScout - YouTube setup
echo Paste your key at the masked prompt. It will be sent only to Google for verification.
echo On success it will be saved in the local .env file and Studio will start.
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $s=Read-Host 'YouTube API key' -AsSecureString; if (!$s.Length) {exit 1}; $env:CLIPSCOUT_SETUP_KEY=[Net.NetworkCredential]::new('',$s).Password; node .\connect-youtube.mjs; exit $LASTEXITCODE"
if errorlevel 1 (
  echo Setup stopped. Your existing configuration was kept.
  pause
  exit /b 1
)
set "YOUTUBE_API_KEY="
call Start-ClipScout.cmd
