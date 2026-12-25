@echo off
setlocal
cd /d "%~dp0"
set FILES=index.html styles.css ai_assistant.css edition.js data.js i18n.js app.js cloud_sync.js ai_assistant.js manifest.json sw.js icon.svg privacy.html terms.html

echo === 1/2 Building & Deploying AuraCare AUS (https://auracare-aus.pages.dev) ===
set DIST_AU=%TEMP%\auracare_aus_dist
if exist "%DIST_AU%" rmdir /s /q "%DIST_AU%"
mkdir "%DIST_AU%"
for %%F in (%FILES%) do copy /y "%%F" "%DIST_AU%\" >nul
echo window.AURACARE_EDITION_LOCK='AU'; window.AURACARE_EDITION='AU'; > "%DIST_AU%\edition.js"
call npx wrangler pages deploy "%DIST_AU%" --project-name=auracare-aus --branch=main
rmdir /s /q "%DIST_AU%"

echo.
echo === 2/2 Building & Deploying AuraCare USA (https://auracare-usa.pages.dev) ===
set DIST_US=%TEMP%\auracare_usa_dist
if exist "%DIST_US%" rmdir /s /q "%DIST_US%"
mkdir "%DIST_US%"
for %%F in (%FILES%) do copy /y "%%F" "%DIST_US%\" >nul
echo window.AURACARE_EDITION_LOCK='US'; window.AURACARE_EDITION='US'; > "%DIST_US%\edition.js"
call npx wrangler pages deploy "%DIST_US%" --project-name=auracare-usa --branch=main
rmdir /s /q "%DIST_US%"
pause
