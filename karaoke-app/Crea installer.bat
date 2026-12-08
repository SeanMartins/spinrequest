@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Creo l'installer di SpinRequest Karaoke...
where npm >nul 2>nul || (echo Manca Node.js: installalo da https://nodejs.org ^(versione LTS^) e riprova. & pause & exit /b 1)
call npm install || goto errore
if not exist licenza-pubblica.pem (call npm run licenza -- --pubblica 2>nul || call npm run licenza -- --init || goto errore)
call npm test || goto errore
call npm run dist || goto errore
echo.
echo Fatto: l'installer e' nella cartella dist.
explorer dist
pause
exit /b 0
:errore
echo Qualcosa non ha funzionato: manda uno screenshot a Claude.
pause
