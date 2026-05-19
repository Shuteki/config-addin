@echo off
cd /d "%~dp0"
powershell -ExecutionPolicy Bypass -File "build.ps1"
if %ERRORLEVEL% neq 0 (
    echo.
    echo The script encountered an error (code %ERRORLEVEL%). Press any key to exit...
    pause > nul
)
scripts_model