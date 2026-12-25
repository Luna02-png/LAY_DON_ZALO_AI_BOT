@echo off
REM ==== CAI DAT TOOL LAY DON ZALO (moi may chay 1 lan) ====
setlocal
cd /d "%~dp0"
set "PYCMD="
where py >nul 2>nul && set "PYCMD=py -3"
if not defined PYCMD ( where python >nul 2>nul && set "PYCMD=python" )
if not defined PYCMD (
  echo May nay chua co Python. Tai tai https://www.python.org/downloads/
  echo Nho tick "Add python.exe to PATH" khi cai, roi chay lai file nay.
  pause & exit /b 1
)
if not exist ".venv\Scripts\python.exe" (
  echo [1/3] Tao moi truong Python rieng...
  %PYCMD% -m venv .venv || ( echo Tao .venv loi & pause & exit /b 1 )
)
echo [2/3] Cai thu vien...
".venv\Scripts\python.exe" -m pip install --upgrade playwright gspread google-auth requests || ( echo Cai thu vien loi, kiem tra mang & pause & exit /b 1 )
echo [3/3] Kiem tra Chrome...
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" goto :ok
if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" goto :ok
if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" goto :ok
".venv\Scripts\python.exe" -m playwright install chromium
:ok
echo.
echo XONG. Tu gio chi can mo file CHAY.bat
pause
