@echo off
setlocal

cd /d "%~dp0"
if errorlevel 1 goto error

echo [1/5] Pulling latest changes from origin...
git pull origin
if errorlevel 1 goto error

echo.
echo [2/5] Installing dependencies...
call npm install --legacy-peer-deps
if errorlevel 1 goto error

echo.
echo [3/5] Building project...
call npm run build
if errorlevel 1 goto error

echo.
echo [4/5] Deploying Cloudflare Worker...
call npx wrangler deploy
if errorlevel 1 goto error

echo.
echo [5/5] Deploying Cloudflare Pages...
call npx wrangler pages deploy .\dist --project-name=borderline --branch=main
if errorlevel 1 goto error

echo.
echo All operations completed successfully!
echo Worker: https://borderline.emzii.workers.dev
echo Pages:  https://borderline-8gy.pages.dev
goto end

:error
echo.
echo Operation failed! Stopping execution...
exit /b 1

:end
pause
