@echo off
cd /d "%~dp0"
start "Drone Pathing Lab Server" /min node server.mjs
timeout /t 1 /nobreak >nul
start "" http://localhost:4173
