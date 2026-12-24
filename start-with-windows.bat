@echo off
rem Run once: the LAN server starts by itself whenever you log in to Windows. Run again: switches that off.
cd /d %~dp0
set "LINKFILE=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\LANShots.cmd"
if exist "%LINKFILE%" goto off
> "%LINKFILE%" echo @start "LANShots server" /min cmd /c ""%~dp0start-server.bat""
if not exist "%LINKFILE%" echo Could not write the start file.& goto end
echo ON: the server now starts with Windows, in a small window in the taskbar.
echo It runs as long as this PC is on. Run this file again to switch it off.
goto end
:off
del "%LINKFILE%"
echo OFF: the server no longer starts with Windows.
:end
pause
