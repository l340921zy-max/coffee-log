@echo off
cd /d "%~dp0"
echo Starting coffee bean log...
start "coffee-llm-proxy" /min cmd /c "node server\proxy.mjs"
start "coffee-log-server" /min cmd /c "npm run dev -- --host 0.0.0.0 --port 5173"
timeout /t 5 /nobreak >nul
start "" http://127.0.0.1:5173/
echo Opened in your browser. Keep the two background windows running.
