@echo off
chcp 65001 >nul
cd /d "%~dp0"
rem Do not run python.exe or claude.exe from this folder: a shared site could carry fake copies.
set NoDefaultCurrentDirectoryInExePath=1
python tools\chat_server.py --login
echo.
python tools\chat_server.py --status
pause
