@echo off
REM Chay 1 lan: tool tu mo moi khi dang nhap Windows. Muon tat thi xoa file lay_don_zalo.bat trong thu muc vua hien ra.
set "S=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
> "%S%\lay_don_zalo.bat" echo @start "" /min "%~dp0CHAY.bat"
echo XONG. Tool se tu mo cung Windows.
explorer "%S%"
pause
