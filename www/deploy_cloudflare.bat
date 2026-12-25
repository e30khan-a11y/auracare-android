@echo off
setlocal
cd /d "%~dp0"
set FILES=index.html styles.css ai_assistant.css edition.js data.js i18n.js app.js cloud_sync.js ai_assistant.js manifest.json sw.js icon.svg icon-192.png icon-512.png privacy.html terms.html
set DIST=%TEMP%\auracare_global_dist
if exist "%DIST%" rmdir /s /q "%DIST%"
mkdir "%DIST%"
for %%F in (%FILES%) do copy /y "%%F" "%DIST%\" >nul
echo === Deploying AuraCare Global (https://auracare-app.pages.dev) ===
call npx wrangler pages deploy "%DIST%" --project-name=auracare-app --branch=main
echo === Deploying AuraCare AUS Mirror (https://auracare-aus.pages.dev) ===
call npx wrangler pages deploy "%DIST%" --project-name=auracare-aus --branch=main
echo === Deploying AuraCare USA Mirror (https://auracare-usa.pages.dev) ===
call npx wrangler pages deploy "%DIST%" --project-name=auracare-usa --branch=main
rmdir /s /q "%DIST%"
pause
