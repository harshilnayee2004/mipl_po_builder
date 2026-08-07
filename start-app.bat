@echo off
cd /d "%~dp0"

if not exist "node_modules\concurrently" (
  echo [Info] Installing dependencies...
  call npm install
)

set CHROME="C:\Program Files\Google\Chrome\Application\chrome.exe"
set CHROME86="C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
set EDGE="C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

if exist %CHROME% (
  start "" %CHROME% --app=http://localhost:5173
) else if exist %CHROME86% (
  start "" %CHROME86% --app=http://localhost:5173
) else if exist %EDGE% (
  start "" %EDGE% --app=http://localhost:5173
) else (
  start "" http://localhost:5173
)

npm start
