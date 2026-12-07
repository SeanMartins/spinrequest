// Test di firestore.rules e storage.rules contro gli emulatori Firebase (progetto demo-spinrequest:
// esiste solo negli emulatori, nessun accesso alla produzione). Avvio: vedi tests/rules/README.md.
// Esce con codice 1 se anche un solo test fallisce.
import fs from 'fs';
import { fileURLToPath } from 'url';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, getDocs, addDoc, updateDoc, deleteDoc, collection, collectionGroup, query, where, limit, increment, Timestamp } from 'firebase/firestore';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const env = await initializeTestEnvironment({
  projectId: 'demo-spinrequest',
  firestore: { rules: fs.readFileSync(REPO + 'firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  storage: { rules: fs.readFileSync(REPO + 'storage.rules', 'utf8'), host: '127.0.0.1', port: 9199 },
});

const results = [];
async function t(group, name, expect, fn) {
  try {
    await (expect === 'ok' ? assertSucceeds(fn()) : assertFails(fn()));
    results.push({ group, name, expect, pass: true });
  } catch (e) {
    results.push({ group, name, expect, pass: false, err: String(e.message || e).split('\n')[0] });
  }
}

// ── Dati iniziali (senza regole) ──
const now = new Date().toISOString();
await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  await setDoc(doc(db, 'djs/djA'), { djName: 'DJ A' });
  await setDoc(doc(db, 'djs/djB'), { djName: 'DJ B' });
  await setDoc(doc(db, 'events/evA'), { djUid: 'djA', name: 'Evento A', code: 'AAA111', active: true, archived: false });
  await setDoc(doc(db, 'events/evA_off'), { djUid: 'djA', name: 'Evento A spento', code: 'AAA222', active: false });
  await setDoc(doc(db, 'events/evB'), { djUid: 'djB', name: 'Evento B', code: 'BBB111', active: true });
  // Scadenza delle richieste (closesAt, 06:00 del giorno dopo la data dell'evento).
  await setDoc(doc(db, 'events/evA_open'), { djUid: 'djA', name: 'Evento aperto', code: 'AAA333', active: true, closesAt: Timestamp.fromMillis(Date.now() + 3 * 3600 * 1000) });
  await setDoc(doc(db, 'events/evA_expired'), { djUid: 'djA', name: 'Evento scaduto', code: 'AAA444', active: true, closesAt: Timestamp.fromMillis(Date.now() - 60 * 1000) });
  await setDoc(doc(db, 'events/evA/requests/rA'), { title: 'Song A', artist: 'X', guestName: '', played: false, createdAt: now });
  await setDoc(doc(db, 'events/evB/requests/rB'), { title: 'Song B', artist: 'Y', guestName: '', played: false, createdAt: now });
  await setDoc(doc(db, 'events/evA/requests/rLegacy'), { title: 'Old', artist: 'Z', guestName: '', tip: 5, source: 'spotify', played: false, createdAt: now });
  await setDoc(doc(db, 'events/evA/suggestions/s1'), { text: 'Idea', guestName: 'G', votes: 3, createdAt: now });
});

const guest = env.unauthenticatedContext().firestore();
const djA = env.authenticatedContext('djA').firestore();
const djB = env.authenticatedContext('djB').firestore();

const valid = (extra = {}) => ({ title: 'One More Time', artist: 'Daft Punk', album: 'Discovery', thumb: 'https://is1-ssl.mzstatic.com/image/x/100x100bb.jpg', source: 'search', guestName: 'Sara', tipIntent: 5, played: false, createdAt: now, ...extra });
const reqs = (db, ev) => collection(db, `events/${ev}/requests`);

// ── OSPITE SENZA LOGIN ──
const G = 'Ospite (senza login)';
await t(G, 'cerca evento per codice: code + active + limit 1 (query di guest.html)', 'ok', () => getDocs(query(collection(guest, 'events'), where('code', '==', 'AAA111'), where('active', '==', true), limit(1))));
await t(G, 'cerca per codice senza limit', 'deny', () => getDocs(query(collection(guest, 'events'), where('code', '==', 'AAA111'), where('active', '==', true))));
await t(G, 'cerca per codice con limit 1 ma senza filtro active', 'deny', () => getDocs(query(collection(guest, 'events'), where('code', '==', 'AAA111'), limit(1))));
await t(G, 'elenca tutti gli eventi', 'deny', () => getDocs(collection(guest, 'events')));
await t(G, 'elenca tutti gli eventi attivi (limit 50)', 'deny', () => getDocs(query(collection(guest, 'events'), where('active', '==', true), limit(50))));
await t(G, 'elenca gli eventi di un DJ (djUid, senza limit)', 'deny', () => getDocs(query(collection(guest, 'events'), where('djUid', '==', 'djA'))));
await t(G, 'LIMITE NOTO: un evento attivo con filtro diverso dal codice (djUid + active + limit 1)', 'ok', () => getDocs(query(collection(guest, 'events'), where('djUid', '==', 'djA'), where('active', '==', true), limit(1))));
await t(G, 'legge un singolo evento per id', 'ok', () => getDoc(doc(guest, 'events/evA')));
await t(G, 'legge la coda di un evento (requests, played == false)', 'ok', () => getDocs(query(collection(guest, 'events/evA/requests'), where('played', '==', false))));
await t(G, 'legge una singola richiesta (stato "inviata")', 'ok', () => getDoc(doc(guest, 'events/evA/requests/rA')));
await t(G, 'query su TUTTE le richieste (collection group)', 'deny', () => getDocs(collectionGroup(guest, 'requests')));
await t(G, 'query su TUTTE le proposte (collection group)', 'deny', () => getDocs(collectionGroup(guest, 'suggestions')));
await t(G, 'legge profilo DJ', 'ok', () => getDoc(doc(guest, 'djs/djA')));
await t(G, 'invia richiesta valida (ricerca, mancia promessa €5)', 'ok', () => addDoc(reqs(guest, 'evA'), valid()));
await t(G, 'invia richiesta valida scritta a mano, senza copertina né mancia', 'ok', () => addDoc(reqs(guest, 'evA'), valid({ source: 'manual', thumb: '', album: '', tipIntent: 0, guestName: '' })));
await t(G, 'evento attivo con scadenza nel futuro', 'ok', () => addDoc(reqs(guest, 'evA_open'), valid()));
await t(G, 'evento attivo ma scaduto (dopo le 06:00 del giorno dopo)', 'deny', () => addDoc(reqs(guest, 'evA_expired'), valid()));
await t(G, 'evento spento (active false)', 'deny', () => addDoc(reqs(guest, 'evA_off'), valid()));
await t(G, 'thumb javascript:', 'deny', () => addDoc(reqs(guest, 'evA'), valid({ thumb: 'javascript:alert(1)' })));
await t(G, 'thumb http (non https)', 'deny', () => addDoc(reqs(guest, 'evA'), valid({ thumb: 'http://example.com/a.jpg' })));
await t(G, 'thumb con virgolette per uscire dall\'attributo (XSS)', 'deny', () => addDoc(reqs(guest, 'evA'), valid({ thumb: 'https://x.com/a.jpg" onerror="alert(1)' })));
await t(G, 'thumb troppo lunga (>500)', 'deny', () => addDoc(reqs(guest, 'evA'), valid({ thumb: 'https://x.com/' + 'a'.repeat(600) })));
await t(G, 'campo vecchio "tip" (XSS via €${tip})', 'deny', () => addDoc(reqs(guest, 'evA'), valid({ tip: '<img src=x onerror=alert(1)>' })));
await t(G, 'tipIntent come stringa', 'deny', () => addDoc(reqs(guest, 'evA'), valid({ tipIntent: '5<script>' })));
await t(G, 'tipIntent negativa', 'deny', () => addDoc(reqs(guest, 'evA'), valid({ tipIntent: -1 })));
await t(G, 'tipIntent oltre €500', 'deny', () => addDoc(reqs(guest, 'evA'), valid({ tipIntent: 1000 })));
await t(G, 'campo extra non previsto', 'deny', () => addDoc(reqs(guest, 'evA'), valid({ isAdmin: true })));
await t(G, 'richiesta già "suonata"', 'deny', () => addDoc(reqs(guest, 'evA'), valid({ played: true })));
await t(G, 'titolo vuoto', 'deny', () => addDoc(reqs(guest, 'evA'), valid({ title: '' })));
await t(G, 'titolo oltre 200 caratteri', 'deny', () => addDoc(reqs(guest, 'evA'), valid({ title: 'x'.repeat(201) })));
await t(G, 'source non ammessa', 'deny', () => addDoc(reqs(guest, 'evA'), valid({ source: 'spotify' })));
await t(G, 'richiesta a evento non attivo', 'deny', () => addDoc(reqs(guest, 'evA_off'), valid()));
await t(G, 'segna come suonata una richiesta altrui', 'deny', () => updateDoc(doc(guest, 'events/evA/requests/rA'), { played: true }));
await t(G, 'modifica il titolo di una richiesta altrui', 'deny', () => updateDoc(doc(guest, 'events/evA/requests/rA'), { title: 'hacked' }));
await t(G, 'elimina una richiesta altrui', 'deny', () => deleteDoc(doc(guest, 'events/evA/requests/rA')));
await t(G, 'crea un evento', 'deny', () => setDoc(doc(guest, 'events/evX'), { djUid: 'djA', name: 'x', code: 'X', active: true }));
await t(G, 'modifica un evento', 'deny', () => updateDoc(doc(guest, 'events/evA'), { name: 'x' }));
await t(G, 'modifica profilo DJ', 'deny', () => updateDoc(doc(guest, 'djs/djA'), { paypalLink: 'https://evil.example' }));
await t(G, 'propone un brano (suggerimento valido)', 'ok', () => addDoc(collection(guest, 'events/evA/suggestions'), { text: 'Calvin Harris – Summer', guestName: 'Sara', votes: 0, createdAt: now }));
await t(G, 'propone con voti già alti', 'deny', () => addDoc(collection(guest, 'events/evA/suggestions'), { text: 'x', guestName: 'y', votes: 99, createdAt: now }));
await t(G, 'vota +1', 'ok', () => updateDoc(doc(guest, 'events/evA/suggestions/s1'), { votes: increment(1) }));
await t(G, 'vota +5 in un colpo', 'deny', () => updateDoc(doc(guest, 'events/evA/suggestions/s1'), { votes: increment(5) }));
await t(G, 'cambia il testo di un suggerimento', 'deny', () => updateDoc(doc(guest, 'events/evA/suggestions/s1'), { text: 'x' }));
await t(G, 'elimina un suggerimento', 'deny', () => deleteDoc(doc(guest, 'events/evA/suggestions/s1')));

// ── DJ A (proprietario di evA) ──
const A = 'DJ A (loggato)';
await t(A, 'scrive il proprio profilo', 'ok', () => setDoc(doc(djA, 'djs/djA'), { djName: 'DJ A', bio: 'ok' }, { merge: true }));
await t(A, 'scrive il profilo di DJ B', 'deny', () => setDoc(doc(djA, 'djs/djB'), { djName: 'pwned' }, { merge: true }));
await t(A, 'crea un evento suo', 'ok', () => setDoc(doc(djA, 'events/evA_new'), { djUid: 'djA', name: 'Nuovo', code: 'NEW111', active: false, archived: false }));
await t(A, 'crea un evento intestato a DJ B', 'deny', () => setDoc(doc(djA, 'events/evFake'), { djUid: 'djB', name: 'Falso', code: 'FAKE11', active: true }));
await t(A, 'elenca i propri eventi (query della home)', 'ok', () => getDocs(query(collection(djA, 'events'), where('djUid', '==', 'djA'))));
await t(A, 'elenca gli eventi di DJ B', 'deny', () => getDocs(query(collection(djA, 'events'), where('djUid', '==', 'djB'))));
await t(A, 'elenca tutti gli eventi', 'deny', () => getDocs(collection(djA, 'events')));
await t(A, 'query su tutte le richieste (collection group)', 'deny', () => getDocs(collectionGroup(djA, 'requests')));
await t(A, 'aggiorna un evento suo (avvia/chiudi/archivia)', 'ok', () => updateDoc(doc(djA, 'events/evA'), { active: true, archived: false }));
await t(A, 'cede un suo evento a DJ B (cambia djUid)', 'deny', () => updateDoc(doc(djA, 'events/evA'), { djUid: 'djB' }));
await t(A, 'aggiorna un evento di DJ B', 'deny', () => updateDoc(doc(djA, 'events/evB'), { active: false }));
await t(A, 'elimina un evento di DJ B', 'deny', () => deleteDoc(doc(djA, 'events/evB')));
await t(A, 'segna suonata una richiesta del suo evento', 'ok', () => updateDoc(doc(djA, 'events/evA/requests/rA'), { played: true, playedAt: now }));
await t(A, 'rimette in coda una richiesta del suo evento', 'ok', () => updateDoc(doc(djA, 'events/evA/requests/rA'), { played: false }));
await t(A, 'segna suonata una richiesta vecchia (campo "tip")', 'ok', () => updateDoc(doc(djA, 'events/evA/requests/rLegacy'), { played: true, playedAt: now }));
await t(A, 'modifica il titolo di una richiesta del suo evento', 'deny', () => updateDoc(doc(djA, 'events/evA/requests/rA'), { title: 'x' }));
await t(A, 'segna suonata una richiesta dell\'evento di DJ B', 'deny', () => updateDoc(doc(djA, 'events/evB/requests/rB'), { played: true }));
await t(A, 'elimina una richiesta dell\'evento di DJ B', 'deny', () => deleteDoc(doc(djA, 'events/evB/requests/rB')));
await t(A, 'elimina una richiesta del suo evento', 'ok', () => deleteDoc(doc(djA, 'events/evA/requests/rA')));
await t(A, 'elimina un suggerimento del suo evento', 'ok', () => deleteDoc(doc(djA, 'events/evA/suggestions/s1')));
await t(A, 'elimina il proprio evento', 'ok', () => deleteDoc(doc(djA, 'events/evA_new')));
// Lettura: per scelta le regole lasciano gli eventi leggibili da tutti (la pagina ospiti li cerca per codice).
await t(A, 'legge un evento di DJ B (lettura pubblica)', 'ok', () => getDoc(doc(djA, 'events/evB')));
await t(A, 'legge le richieste dell\'evento di DJ B (lettura pubblica)', 'ok', () => getDocs(reqs(djA, 'evB')));

// ── DJ B ──
const B = 'DJ B (loggato)';
await t(B, 'segna suonata una richiesta di DJ A', 'deny', () => updateDoc(doc(djB, 'events/evA/requests/rLegacy'), { played: false }));
await t(B, 'archivia un evento di DJ A', 'deny', () => updateDoc(doc(djB, 'events/evA'), { archived: true }));
await t(B, 'aggiorna il proprio evento', 'ok', () => updateDoc(doc(djB, 'events/evB'), { name: 'Evento B rinominato' }));

// ── STORAGE: foto profilo ──
const S = 'Storage (foto profilo)';
const bytes = (n) => new Uint8Array(n).fill(7);
const put = (ctx, path, n, type) => ctx.storage().ref(path).put(bytes(n), { contentType: type }).then((s) => s);
const ctxGuest = env.unauthenticatedContext();
const ctxA = env.authenticatedContext('djA');
const ctxB = env.authenticatedContext('djB');
await t(S, 'DJ A carica la propria foto (JPEG 150 KB)', 'ok', () => put(ctxA, 'dj-photos/djA/profile.jpg', 150 * 1024, 'image/jpeg'));
await t(S, 'DJ A carica una foto di 1,9 MB', 'ok', () => put(ctxA, 'dj-photos/djA/profile.jpg', 1.9 * 1024 * 1024 | 0, 'image/jpeg'));
await t(S, 'DJ A carica una foto oltre 2 MB', 'deny', () => put(ctxA, 'dj-photos/djA/profile.jpg', 2 * 1024 * 1024 + 1, 'image/jpeg'));
await t(S, 'DJ A carica un file non immagine (text/plain)', 'deny', () => put(ctxA, 'dj-photos/djA/profile.jpg', 1024, 'text/plain'));
await t(S, 'DJ A carica un file html travestito', 'deny', () => put(ctxA, 'dj-photos/djA/profile.jpg', 1024, 'text/html'));
await t(S, 'DJ B carica nella cartella di DJ A', 'deny', () => put(ctxB, 'dj-photos/djA/profile.jpg', 1024, 'image/jpeg'));
await t(S, 'ospite senza login carica una foto', 'deny', () => put(ctxGuest, 'dj-photos/djA/profile.jpg', 1024, 'image/jpeg'));
await t(S, 'DJ A carica fuori da dj-photos/', 'deny', () => put(ctxA, 'altro/file.jpg', 1024, 'image/jpeg'));
await t(S, 'ospite senza login legge la foto del DJ', 'ok', () => ctxGuest.storage().ref('dj-photos/djA/profile.jpg').getMetadata());
await t(S, 'DJ B elimina la foto di DJ A', 'deny', () => ctxB.storage().ref('dj-photos/djA/profile.jpg').delete());
await t(S, 'DJ A elimina la propria foto', 'ok', () => ctxA.storage().ref('dj-photos/djA/profile.jpg').delete());

await env.cleanup();

const fails = results.filter((r) => !r.pass);
let group = '';
for (const r of results) {
  if (r.group !== group) { group = r.group; console.log('\n## ' + group); }
  console.log(`${r.pass ? 'PASS' : 'FAIL'}  [atteso ${r.expect === 'ok' ? 'consentito' : 'negato'}]  ${r.name}${r.err ? '  → ' + r.err : ''}`);
}
console.log(`\n${results.length - fails.length}/${results.length} test superati`);
process.exit(fails.length ? 1 : 0);
