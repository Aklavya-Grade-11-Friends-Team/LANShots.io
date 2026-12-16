@echo off
cd /d %~dp0
if exist node\node.exe (node\node.exe server\server.js) else (node server\server.js)
pause
