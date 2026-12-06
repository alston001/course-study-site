@echo off
chcp 65001 >nul
cd /d "%~dp0"
rem Do not run python.exe or claude.exe from this folder: a shared site could carry fake copies.
set NoDefaultCurrentDirectoryInExePath=1
title Study site
where python >nul 2>nul || (echo Python 3 is needed: https://www.python.org/downloads/ & pause & exit /b 1)
python tools\chat_server.py
if errorlevel 1 pause
