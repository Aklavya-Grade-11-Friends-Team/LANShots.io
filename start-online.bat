@echo off
cd /d %~dp0
if exist node\node.exe (node\node.exe server\server.js --online) else (node server\server.js --online)
pause
