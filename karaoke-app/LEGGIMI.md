# SpinRequest Karaoke — app per Windows

Regia sul monitor principale, schermo karaoke a tutto schermo sul secondo monitor.
Rispetto al browser: lo schermo va da solo sul 2° monitor, l'audio parte senza clic, la pubblicità è bloccata
(liste di filtri di uBlock), licenza a scadenza, il pulsante ⏻ può chiudere l'app.
L'app carica la regia da spinrequest-khaki.vercel.app: le novità del sito arrivano senza reinstallare.

## Creare l'installer
Doppio clic su `Crea installer.bat` (la prima volta: tasto destro → Esegui come amministratore).
Risultato: `dist\SpinRequest-Karaoke-Setup-1.0.0.exe`. L'installer propone anche uBlock Origin Lite in Chrome ed Edge.

## Licenze (dal telefono)
SpinRequest → 🎤 Karaoke → pannello "Link per il PC" → **🔑 Licenze dell'app per Windows** (pagina licenze.html).
Scrivi il cliente, scegli la durata, **Crea licenza** → codice tipo `KAR-7F3K-92QX-M4TB` da mandare con WhatsApp o email.
Dalla stessa pagina: +30 giorni, disattiva/riattiva, elimina. L'app controlla il codice online a ogni avvio;
senza Internet resta valida al massimo 3 giorni dall'ultimo controllo (mai oltre la scadenza).

## Prove
- `npm test` → licenza (codice valido, scaduto, disattivato, senza Internet, orologio indietro)
- dal progetto: `node tests/karaoke/karaoke.test.mjs` → regia, schermo, pagina licenze
