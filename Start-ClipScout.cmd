@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22 or newer from https://nodejs.org and try again.
  pause
  exit /b 1
)
echo Starting ClipScout. Keep this window open and visit the address printed below.
node studio.mjs
if errorlevel 1 pause
