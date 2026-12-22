@echo off
rem Run LAMP from source on Windows (needs Node.js 22 or newer from nodejs.org)
cd /d "%~dp0"
where npm >nul 2>nul || (echo Please install Node.js from nodejs.org, then run this again. & pause & exit /b 1)
if not exist node_modules\electron call npm install || (pause & exit /b 1)
call npm start || pause
