@echo off
curl -s -f -X POST http://localhost:4700/api/quit >nul && echo Stopped. || echo Not running.
timeout /t 2 >nul
