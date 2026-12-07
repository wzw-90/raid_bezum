@echo off
cd /d "%~dp0"
echo Запуск генератора постеров для рейдов...
start "" http://localhost:5173
npm run dev
pause
