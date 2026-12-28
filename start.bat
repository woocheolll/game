@echo off
cd /d "%~dp0"
if not exist data mkdir data
powershell -NoProfile -Command "Start-Process node -ArgumentList 'server.js','--open' -WindowStyle Hidden -RedirectStandardOutput 'data\server.log' -RedirectStandardError 'data\error.log'"
if errorlevel 1 pause
