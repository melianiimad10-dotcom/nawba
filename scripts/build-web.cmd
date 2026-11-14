@echo off
setlocal
cd /d "%~dp0.."
call npm run build -w @workforce/web
exit /b %ERRORLEVEL%
