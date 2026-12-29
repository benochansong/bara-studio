@echo off
setlocal
set "portable=%LOCALAPPDATA%\BaraStudio\Runtime38\ComfyUI_windows_portable"
if not exist "%portable%\python_embeded\python.exe" (
 echo ComfyUI Portable was not found at "%portable%".
 echo See docs\COMFYUI_INSTALLATION_KO.md
 pause
 exit /b 1
)
cd /d "%portable%" || exit /b 1
echo ComfyUI local only. Press Ctrl+C here to stop your server.
".\python_embeded\python.exe" -s ComfyUI\main.py --windows-standalone-build --listen 127.0.0.1 --port 8188 --offline --disable-auto-launch --disable-all-custom-nodes --preview-method latent2rgb --disable-metadata --disable-assets
if errorlevel 1 (
 echo Check whether port 8188 is already in use.
 pause
 exit /b 1
)
