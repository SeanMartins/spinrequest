# Test delle regole Firestore

Verificano `firestore.rules` (nella radice del repo) contro l'emulatore Firebase, con il progetto
`demo-spinrequest`, che esiste solo nell'emulatore: non toccano mai la produzione.

Requisiti: Node.js 18+, firebase-tools (`npm i -g firebase-tools`), Java 11+ sul PATH.

```sh
cd tests/rules
npm install
npm test
```

Coprono profili DJ, eventi, richieste degli ospiti (anche la chiusura: evento spento o dopo
`closesAt`), proposte per la playlist, preventivi (`offers`) e agenda/clienti (`bookings`).
Rilanciali prima di pubblicare ogni modifica a `firestore.rules`.
