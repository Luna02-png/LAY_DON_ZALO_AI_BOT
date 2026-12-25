@echo off
chcp 65001 >nul
cd /d "%~dp0"
set PYTHONUTF8=1
if not exist ".venv\Scripts\python.exe" ( echo Chay cai_dat.bat truoc & pause & exit /b 1 )
title Lay don Zalo
".venv\Scripts\python.exe" zalo_order_runner.py %*
pause
