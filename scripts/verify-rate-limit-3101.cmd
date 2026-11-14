@echo off
setlocal
cd /d "%~dp0.."
set API_URL=http://localhost:3101
node scripts\verify-rate-limit.mjs
exit /b %ERRORLEVEL%
