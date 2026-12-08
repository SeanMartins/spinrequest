@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === Nuova licenza SpinRequest Karaoke ===
echo.
set "CLIENTE="
set /p "CLIENTE=Nome del cliente (es. Radisson Blu): "
if "%CLIENTE%"=="" (echo Serve il nome del cliente. & pause & exit /b 1)
set "GIORNI="
set /p "GIORNI=Quanti giorni deve durare (es. 30, invio = 30): "
if "%GIORNI%"=="" set "GIORNI=30"
call npm run licenza --silent -- --cliente "%CLIENTE%" --giorni %GIORNI% > "%TEMP%\sr-licenza.txt" || (type "%TEMP%\sr-licenza.txt" & echo Qualcosa non ha funzionato: manda uno screenshot a Claude. & pause & exit /b 1)
type "%TEMP%\sr-licenza.txt"
powershell -NoProfile -Command "(Get-Content -Raw $env:TEMP\sr-licenza.txt) -split \"`n\" | Where-Object { $_ -match ^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\s*$ } | Select-Object -Last 1 | ForEach-Object { $_.Trim() } | Set-Clipboard"
del "%TEMP%\sr-licenza.txt" >nul 2>nul
echo Il codice e' gia' copiato: incollalo nell'app con Ctrl+V e premi Attiva.
echo.
pause
