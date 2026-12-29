@echo off
cd /d "%~dp0"
REM Solo static server (no Node). Game is at /play/ — co-op needs play-multiplayer.cmd.
start "" http://localhost:8081/play/
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" -Port 8081
