@echo off
cd /d "%~dp0"
echo Starting Hold Still co-op server...
echo Open http://localhost:8081/  then Host or Join.
start "" http://localhost:8081/
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is required for co-op. Install from https://nodejs.org/
  pause
  exit /b 1
)
if not exist "node_modules\ws" call npm install
set PORT=8081
node server\index.mjs
