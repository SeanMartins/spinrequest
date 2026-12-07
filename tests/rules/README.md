# Test delle regole Firebase

Verificano `firestore.rules` e `storage.rules` (nella radice del repo) contro gli emulatori Firebase,
con il progetto `demo-spinrequest`, che esiste solo negli emulatori: non toccano mai la produzione.

## Requisiti

- Node.js 18+
- firebase-tools (`npm i -g firebase-tools`)
- Java 11+ sul PATH (serve all'emulatore di Firestore). Va bene un JDK Temurin 21.

## Avvio

```sh
cd tests/rules
npm install
npm test
```

`npm test` avvia gli emulatori con `../../firebase.json`, lancia `rules.test.mjs`, li spegne e
stampa un elenco PASS/FAIL. Esce con codice diverso da 0 se un test fallisce.

Rilanciali ogni volta che modifichi `firestore.rules` o `storage.rules`, prima di pubblicarle.

## Cosa coprono

- **Ospite senza login**: ricerca evento per codice (solo `limit 1` su eventi attivi), invio richieste
  valide e rifiuto di `thumb`/`tipIntent` non validi, campi extra, eventi non attivi; nessuna modifica a
  richieste, eventi o profili; proposte e voti +1.
- **DJ**: gestisce solo i propri eventi, richieste e proposte; non può intestare o cedere eventi ad altri.
- **Lettura**: niente elenco completo degli eventi né query collection group su `requests`/`suggestions`.
  Il test "LIMITE NOTO" documenta che con `limit 1` un evento attivo resta trovabile anche con filtri
  diversi dal codice (le regole non possono imporre il campo del filtro).
- **Storage**: foto profilo `dj-photos/{uid}/…` solo del proprietario, solo `image/*`, max 2 MB,
  lettura pubblica.
