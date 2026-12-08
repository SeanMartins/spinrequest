# SpinRequest Karaoke — app per Windows

Regia sul monitor principale, schermo karaoke a tutto schermo sul secondo monitor.
Rispetto al browser: lo schermo va da solo sul 2° monitor, l'audio parte senza clic, la pubblicità è bloccata
(liste di filtri di uBlock), licenza a scadenza, il pulsante ⏻ può chiudere l'app.
L'app carica la regia da spinrequest-khaki.vercel.app: le novità del sito arrivano senza reinstallare.

## Prima volta (solo sul PC di Sean)
1. Installa Node.js LTS da nodejs.org (se non c'è già).
2. In questa cartella:  `npm install`
3. Crea le chiavi delle licenze:  `npm run licenza -- --init`
   - privata: `Documenti\claude\licenze-karaoke-PRIVATO\chiave-privata.pem` → non condividerla, non va su GitHub
   - pubblica: `licenza-pubblica.pem` qui → entra nell'installer

## Creare l'installer
`npm run dist` → `dist\SpinRequest-Karaoke-Setup-1.0.0.exe`
L'installer propone anche uBlock Origin Lite ufficiale in Chrome ed Edge (build\installer.nsh).

## Creare una licenza per un cliente
`npm run licenza -- --cliente "Radisson Blu" --giorni 30`  (oppure `--fino 2027-06-30`)
Il codice stampato si incolla all'avvio dell'app (o in un file `licenza.txt` accanto all'app).
Elenco delle licenze emesse: `licenze-karaoke-PRIVATO\emesse.csv`.

## Prove
- `npm test` → licenza (firma, scadenza, manomissioni, orologio indietro)
- dal progetto: `node tests/karaoke/karaoke.test.mjs` → regia e schermo
