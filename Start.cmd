@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Install Node.js 24.12 or newer & pause & exit /b 1)
if not exist node_modules\.bin\prisma.cmd (
 call npm ci --no-audit --no-fund || (pause & exit /b 1)
)
if not exist dist\main.js (
 call npm run build || (pause & exit /b 1)
) else if not exist public\index.html (
 call npm run build || (pause & exit /b 1)
)
set "TIROTEX_OPEN=1"
call npm start
if errorlevel 1 pause
