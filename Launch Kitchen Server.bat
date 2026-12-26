@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed or is not available on PATH.
  echo Install/enable the already-approved Node.js runtime, then try again.
  pause
  exit /b 1
)
call npm.cmd run host:build
if errorlevel 1 exit /b 1
start "Kitchen Server Manager" "http://localhost:5173/manager"
node server\host.mjs
if errorlevel 1 pause
