@echo off
setlocal
cd /d "%~dp0"
if errorlevel 1 exit /b 1

powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\deploy.ps1"
set "DEPLOY_EXIT=%ERRORLEVEL%"

echo.
if "%DEPLOY_EXIT%"=="0" (
  echo Deployment completed successfully.
) else (
  echo Deployment failed. See the messages above.
)
exit /b %DEPLOY_EXIT%
