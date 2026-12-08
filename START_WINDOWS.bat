@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Node.js is not installed or not on PATH. Install Node.js 18 or newer and reopen this file.
 pause
 exit /b 1
)
echo Open http://localhost:5173 in Chrome or Edge.
node server.js
pause
