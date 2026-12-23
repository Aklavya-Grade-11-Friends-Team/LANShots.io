@echo off
cd /d %~dp0
if exist node\node.exe (node\node.exe server\check.js) else (node server\check.js)
pause
