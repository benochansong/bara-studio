@echo off
setlocal
cd /d "%~dp0" || goto fail
if exist ".tools\node-v24.24.0-win-x64\npm.cmd" set "PATH=%CD%\.tools\node-v24.24.0-win-x64;%PATH%"
where node.exe >nul 2>&1 || goto missing
where npm.cmd >nul 2>&1 || goto missing
node -e "const [m,n]=process.versions.node.split('.').map(Number);process.exit(m>22||m===22&&n>=13?0:1)" || goto missing
if not exist "node_modules\.bin\electron-vite.cmd" goto install
call npm.cmd ls --depth=0 --silent >nul 2>&1
if errorlevel 1 goto install
goto start
:install
echo Installing BARA STUDIO dependencies...
call npm.cmd install
if errorlevel 1 goto fail
:start
if not exist "resources\ffmpeg\win32-x64\ffmpeg.exe" echo Media conversion unavailable unless a trusted alternative is configured.
if not exist "resources\ffmpeg\win32-x64\ffprobe.exe" echo For media analysis see docs\FFMPEG_INSTALLATION.md
echo Starting BARA STUDIO...
call npm.cmd run dev
if errorlevel 1 goto fail
exit /b 0
:missing
echo Install Node.js 24 LTS with npm from https://nodejs.org/ and try again.
pause
exit /b 1
:fail
echo BARA STUDIO could not start. See the error above.
pause
exit /b 1
