# STATO — SpinRequest

Versione online: main con karaoke (8/12/2026) · regole Firestore pubblicate · YT_API_KEY solo Production

## Decisioni
- Si lavora sempre su GitHub main (= produzione). Il vecchio lavoro locale del 4/11 è nel ramo restyling-locale-novembre.
- Esistono due restyling non pubblicati (restyling-2026 e restyling-locale-novembre): scegliere quale tenere prima di riportarlo.
- Karaoke v1 = pagine web (karaoke.html regia + karaoke-schermo.html sul 2° monitor), canale BroadcastChannel "sr-karaoke".
  Versione karaoke cercata con YouTube Data API (api/karaoke.js, variabile Vercel YT_API_KEY), salvata sulla richiesta (ytId, ytTitle).
- Ospiti dal QR dello schermo: guest.html?e=CODICE&k=1(&lang=xx): testi "nome o gruppo", la richiesta ha kind:"karaoke".
  La regia karaoke mostra solo kind karaoke; la coda del DJ (index.html) le esclude. Stessa serata, code separate.

- Link per il PC del karaoke (karaoke.html?t=TOKEN): karaokeSessions/{token} creato dal DJ (scadenza max 2 giorni),
  il PC entra con accesso anonimo e si registra in karaokeDevices/{uid}; le regole gli lasciano solo played/playedAt/ytId/ytTitle
  delle richieste karaoke di quella serata. Revoca = cancellare il link. Serve 'Anonimo' attivo in Firebase Authentication.

- Temi schermo: oggetti tema (colori, carattere Google Fonts, effetto neve/braci/coriandoli/stelle/bolle, luci, fiamme, nebbia)
  in karaoke.html (THEMES + 'Genera tema' da parole chiave e colori), salvati per PC in localStorage; lo schermo li applica con variabili CSS.

## Ultimo lavoro (8/12)
- Regole Firestore più strette + .vercelignore (ramo fix/regole-sicurezza, NON ancora pubblicate).
- Karaoke: coda in ordine di arrivo con pallino rosso/verde, clic = parte la versione karaoke sullo schermo,
  salto automatico dei video non incorporabili, versioni alternative, link a mano, QR con lingua e posizione, on/off.
- Prove: tests/karaoke/karaoke.test.mjs 33/33 (Firebase/YouTube finti).

## Prossimo passo
1. Sean: chiave YouTube Data API v3 → Vercel YT_API_KEY; prova dal vivo su anteprima Vercel del ramo feature/karaoke.
2. Eseguibile Windows (Electron): avvio diretto sul 2° monitor, autoplay senza clic, blocco pubblicità integrato, licenza a scadenza
   come Poster Session, niente .bat. L'installer usa karaoke-app/build/installer.nsh (nsis.include): preinstalla uBlock Origin Lite
   ufficiale in Chrome (ddkjiahejlhfcafbddmgiahcphecmpfh) ed Edge (cimighlppcgcoapaliogpjjdehbnofhn) via registro HKCU;
   il browser chiede "Attiva" al primo avvio. Da provare su Windows quando c'è l'installer.
3. FATTO 8/12: karaoke unito in main e online; regole pubblicate. Per le anteprime serve YT_API_KEY anche su Preview.

## Problemi aperti
- Nel browser lo schermo chiede un clic per l'audio (blocco autoplay). Pubblicità: nel browser uBlock Origin Lite (Raymond Hill) sul PC
  della regia; nell'app Electron blocco integrato con le stesse liste di filtri (le estensioni MV3 in Electron non sono affidabili).
- Quota YouTube: 100 ricerche al giorno (la regia ne prepara in anticipo solo 2).
- Email profilo con refuso (gmail.come): da correggere nelle impostazioni.
