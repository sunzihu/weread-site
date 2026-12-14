@echo off
REM 启动微信读书分析站（双击运行）
cd /d "%~dp0"
if "%PORT%"=="" set PORT=8787
echo Starting weread-site on http://127.0.0.1:%PORT% ...
start "" "http://127.0.0.1:%PORT%/"
node server.js
pause
