# STATO — SpinRequest

Online: main = karaoke completo (8/12/2026) · regole Firestore pubblicate 8/12 · YT_API_KEY solo Production

## Decisioni
- Si lavora su GitHub main (= produzione). Vecchio lavoro locale del 4/11 nel ramo restyling-locale-novembre;
  altro restyling non pubblicato in restyling-2026 (da scegliere prima di riprenderlo).
- Karaoke: karaoke.html (regia) + karaoke-schermo.html (2° monitor), canale BroadcastChannel "sr-karaoke" (stesso browser).
- Ricerca versione karaoke: api/karaoke.js (YouTube Data API, YT_API_KEY), risultato salvato sulla richiesta (ytId, ytTitle).
- Ospiti dal QR karaoke: guest.html?e=CODICE&k=1(&lang=xx), solo YouTube, richiesta kind:"karaoke";
  la coda DJ (index.html) esclude kind karaoke, la regia mostra solo quelle.
- Link per il PC (karaoke.html?t=TOKEN): karaokeSessions + karaokeDevices, accesso anonimo, scade (max 2 giorni), revocabile.
- Temi schermo: oggetti tema in karaoke.html (12 pronti + Genera tema da parole chiave/colori), salvati per PC (localStorage).

## Ultimo lavoro (8/12)
- Pagina ospiti ridisegnata (richiesta in primo piano, invio nella casella + barra Invia fissa, Grazie + Seguimi su Instagram).
- Copyright su tutte le pagine; home DJ con + Evento accanto a Lista/Calendario.
- Regia responsive per telefono, centrata, senza zoom, safe area iPhone; schermo adattivo (orizzontale, verticale, ultrawide).
- Prossime richieste che si alternano sullo schermo ogni 10 s.
- Prove: tests/karaoke/karaoke.test.mjs 64/64; tests/rules (da eseguire con l'emulatore: npm test).

## Prossimo passo
1. FATTO (codice) 8/12: telecomando dal telefono via karaokeControl/{eventId} (hub = PC con schermo, cmd = comandi).
   Regole pubblicate 8/12 (karaokeControl + karaokeCache). Da provare dal vivo telefono + PC.
   Memoria canzoni: karaokeCache/{titolo__artista} (scelta DJ = preferita) + s-maxage 7 giorni su /api/karaoke.
2. App Windows (Electron) in karaoke-app/: FATTO il codice 8/12 (schermo sul 2° monitor, autoplay, blocco pubblicità
   @ghostery/adblocker-electron, ⏻ chiude l'app, link serata ricordato). Installer creato da Sean 8/12 (Crea installer.bat).
   Licenze SEMPLIFICATE 8/12: codici KAR-XXXX-XXXX-XXXX in karaokeLicenses, gestiti da licenze.html (solo admin uid),
   controllati online dall'app (3 giorni offline). Rifare l'installer dopo questa modifica e provare con 2 monitor.
3. Temi anche sulla pagina ospiti (opzionale).

## Pubblicato 18/12: coda DJ senza login
- coda.html: elenco richieste al DJ senza login, sola lettura. Link fisso (serata live) oppure ?e=CODICE.
  Non tocca regole né altre pagine. Prove: python3 tests/coda/coda_test.py 12/12 (Firestore finto; da provare dal vivo).

## Problemi aperti
- Anteprime Vercel senza YT_API_KEY (solo Production): rispuntare Preview se servono.
- Bio profilo DJ: "International Dj base in FLorence" da correggere nell'app.
- Quota YouTube ~100 ricerche/giorno.
