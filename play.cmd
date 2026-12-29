@echo off
cd /d "%~dp0"
REM Solo static server (no Node). For online co-op use play-multiplayer.cmd instead.
start "" http://localhost:8081/
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" -Port 8081
