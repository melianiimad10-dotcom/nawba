@echo off
setlocal
cd /d "%~dp0.."
call npm run build -w @nawba/web
exit /b %ERRORLEVEL%
