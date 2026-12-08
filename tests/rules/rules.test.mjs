// Test di firestore.rules (versione in produzione) contro l'emulatore Firebase.
// Progetto demo-spinrequest: esiste solo nell'emulatore, nessun accesso alla produzione.
// Avvio: cd tests/rules && npm install && npm test (serve Java 11+). Esce con 1 se un test fallisce.
import fs from 'fs';
import { fileURLToPath } from 'url';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, getDocs, addDoc, updateDoc, deleteDoc, collection, query, where, limit, increment, Timestamp } from 'firebase/firestore';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const env = await initializeTestEnvironment({
  projectId: 'demo-spinrequest',
  firestore: { rules: fs.readFileSync(REPO + 'firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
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
const ts = (ms) => Timestamp.fromMillis(Date.now() + ms);
await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  await setDoc(doc(db, 'djs/djA'), { djName: 'DJ A' });
  await setDoc(doc(db, 'djs/djB'), { djName: 'DJ B' });
  await setDoc(doc(db, 'events/evA'), { djUid: 'djA', name: 'Evento A (senza closesAt, creato prima)', code: 'AAA111', active: true });
  await setDoc(doc(db, 'events/evA_off'), { djUid: 'djA', name: 'Evento spento', code: 'AAA222', active: false });
  await setDoc(doc(db, 'events/evA_open'), { djUid: 'djA', name: 'Evento aperto', code: 'AAA333', active: true, closesAt: ts(3 * 3600e3) });
  await setDoc(doc(db, 'events/evA_expired'), { djUid: 'djA', name: 'Evento scaduto', code: 'AAA444', active: true, closesAt: ts(-60e3) });
  await setDoc(doc(db, 'events/evA_noactive'), { djUid: 'djA', name: 'Evento senza campo active', code: 'AAA555' });
  await setDoc(doc(db, 'events/evB'), { djUid: 'djB', name: 'Evento B', code: 'BBB111', active: true });
  await setDoc(doc(db, 'events/evA/requests/rA'), { title: 'Song A', artist: 'X', guestName: '', played: false, createdAt: now });
  await setDoc(doc(db, 'events/evA/suggestions/s1'), { text: 'Idea', guestName: 'G', votes: 3, createdAt: now });
  await setDoc(doc(db, 'offers/tokA'), { djUid: 'djA', status: 'open', title: 'Matrimonio', total: 1200 });
  await setDoc(doc(db, 'offers/tokA_acc'), { djUid: 'djA', status: 'open', acceptance: { name: 'Cliente' } });
  await setDoc(doc(db, 'offers/tokA_wd'), { djUid: 'djA', status: 'withdrawn' });
  await setDoc(doc(db, 'bookings/bA'), { djUid: 'djA', date: '2026-12-12', client: 'Cliente A' });
  await setDoc(doc(db, 'events/evA_open/requests/kar1'), { kind: 'karaoke', title: 'Volare', artist: '', guestName: 'Tavolo 4', played: false, createdAt: now });
  await setDoc(doc(db, 'events/evA_open/requests/dj1'), { title: 'Levitating', artist: 'Dua Lipa', guestName: 'Marco', played: false, createdAt: now });
  await setDoc(doc(db, 'karaokeSessions/LINK_REVOCATO_xxxxxxxxxx'), { djUid: 'djA', eventId: 'evA_open', expiresAt: ts(3600e3) });
});

const guest = env.unauthenticatedContext().firestore();
const djA = env.authenticatedContext('djA').firestore();
const djB = env.authenticatedContext('djB').firestore();
const req = (extra = {}) => ({ title: 'One More Time', artist: 'Daft Punk', guestName: 'Sara', album: '', thumb: '', source: 'search', tip: 0, played: false, createdAt: now, ...extra });
const reqs = (db, ev) => collection(db, `events/${ev}/requests`);

// ── Profili DJ ──
const D = 'Profili DJ';
await t(D, 'ospite legge il profilo di un DJ', 'ok', () => getDoc(doc(guest, 'djs/djA')));
await t(D, 'DJ A modifica il proprio profilo', 'ok', () => setDoc(doc(djA, 'djs/djA'), { djName: 'DJ A nuovo' }));
await t(D, 'DJ B modifica il profilo di DJ A', 'deny', () => setDoc(doc(djB, 'djs/djA'), { djName: 'X' }));
await t(D, 'ospite modifica un profilo', 'deny', () => setDoc(doc(guest, 'djs/djA'), { djName: 'X' }));

// ── Eventi ──
const E = 'Eventi';
await t(E, 'ospite cerca un evento per codice (query della pagina ospiti, anche spenti)', 'ok', () => getDocs(query(collection(guest, 'events'), where('code', '==', 'AAA222'), limit(10))));
await t(E, 'ospite legge un evento per id', 'ok', () => getDoc(doc(guest, 'events/evA')));
await t(E, 'DJ A crea un evento con closesAt', 'ok', () => setDoc(doc(djA, 'events/evA_new'), { djUid: 'djA', name: 'Nuovo', code: 'NEW111', active: true, closesAt: ts(20 * 3600e3), createdAt: now }));
await t(E, 'ospite crea un evento', 'deny', () => setDoc(doc(guest, 'events/x'), { djUid: 'djA', name: 'X' }));
await t(E, 'DJ A chiude il proprio evento (active false)', 'ok', () => updateDoc(doc(djA, 'events/evA_open'), { active: false }));
await t(E, 'DJ A riapre il proprio evento con una nuova scadenza', 'ok', () => updateDoc(doc(djA, 'events/evA_open'), { active: true, archived: false, closesAt: ts(3 * 3600e3) }));
await t(E, 'DJ B spegne un evento di DJ A', 'deny', () => updateDoc(doc(djB, 'events/evA'), { active: false }));
await t(E, 'ospite spegne un evento', 'deny', () => updateDoc(doc(guest, 'events/evA'), { active: false }));
await t(E, 'DJ B elimina un evento di DJ A', 'deny', () => deleteDoc(doc(djB, 'events/evA_off')));
await t(E, 'DJ B crea un evento intestato a DJ A', 'deny', () => setDoc(doc(djB, 'events/evFinto'), { djUid: 'djA', name: 'Finto', code: 'FAKE11', active: true }));
await t(E, 'DJ A passa il proprio evento a DJ B', 'deny', () => updateDoc(doc(djA, 'events/evA_off'), { djUid: 'djB' }));

// ── Richieste degli ospiti (con la scadenza "closesAt") ──
const R = 'Richieste';
await t(R, 'ospite invia una richiesta a un evento attivo senza closesAt (evento vecchio)', 'ok', () => addDoc(reqs(guest, 'evA'), req()));
await t(R, 'ospite invia una richiesta prima di closesAt', 'ok', () => addDoc(reqs(guest, 'evA_open'), req()));
await t(R, 'ospite invia una richiesta DOPO closesAt (evento scaduto)', 'deny', () => addDoc(reqs(guest, 'evA_expired'), req()));
await t(R, 'ospite invia una richiesta a un evento chiuso (active false)', 'deny', () => addDoc(reqs(guest, 'evA_off'), req()));
await t(R, 'ospite invia una richiesta a un evento senza campo active', 'deny', () => addDoc(reqs(guest, 'evA_noactive'), req()));
await t(R, 'ospite invia una richiesta a un evento inesistente', 'deny', () => addDoc(reqs(guest, 'nonEsiste'), req()));
await t(R, 'titolo oltre 200 caratteri', 'deny', () => addDoc(reqs(guest, 'evA_open'), req({ title: 'x'.repeat(201) })));
await t(R, 'nome ospite oltre 100 caratteri', 'deny', () => addDoc(reqs(guest, 'evA_open'), req({ guestName: 'x'.repeat(101) })));
await t(R, 'artista mancante', 'deny', () => addDoc(reqs(guest, 'evA_open'), { title: 'T', guestName: '', played: false, createdAt: now }));
await t(R, 'richiesta completa della pagina ospiti (con mancia)', 'ok', () => addDoc(reqs(guest, 'evA_open'), req({ album: 'Album', thumb: 'https://is1.mzstatic.com/a.jpg', source: 'spotify', tip: 5 })));
await t(R, 'titolo vuoto', 'deny', () => addDoc(reqs(guest, 'evA_open'), req({ title: '' })));
await t(R, 'richiesta già segnata come suonata', 'deny', () => addDoc(reqs(guest, 'evA_open'), req({ played: true })));
await t(R, 'campo non previsto', 'deny', () => addDoc(reqs(guest, 'evA_open'), req({ priority: 1 })));
await t(R, 'mancia oltre 500', 'deny', () => addDoc(reqs(guest, 'evA_open'), req({ tip: 501 })));
await t(R, 'richiesta karaoke (kind karaoke)', 'ok', () => addDoc(reqs(guest, 'evA_open'), req({ kind: 'karaoke' })));
await t(R, 'tipo di richiesta non previsto', 'deny', () => addDoc(reqs(guest, 'evA_open'), req({ kind: 'vip' })));
await t(R, 'mancia negativa', 'deny', () => addDoc(reqs(guest, 'evA_open'), req({ tip: -1 })));
await t(R, 'ospite legge la coda', 'ok', () => getDocs(reqs(guest, 'evA')));
await t(R, 'DJ segna una richiesta come suonata', 'ok', () => updateDoc(doc(djA, 'events/evA/requests/rA'), { played: true }));
await t(R, 'DJ B segna come suonata una richiesta di un evento di DJ A', 'deny', () => updateDoc(doc(djB, 'events/evA/requests/rA'), { played: true }));
await t(R, 'DJ B elimina una richiesta di un evento di DJ A', 'deny', () => deleteDoc(doc(djB, 'events/evA/requests/rA')));
await t(R, 'ospite modifica una richiesta', 'deny', () => updateDoc(doc(guest, 'events/evA/requests/rA'), { played: false }));
await t(R, 'ospite elimina una richiesta', 'deny', () => deleteDoc(doc(guest, 'events/evA/requests/rA')));

// ── Proposte per la playlist ──
const P = 'Proposte playlist';
await t(P, 'ospite propone un brano', 'ok', () => addDoc(collection(guest, 'events/evA/suggestions'), { text: 'Brano', guestName: 'Sara', votes: 0, createdAt: now }));
await t(P, 'ospite propone un testo vuoto', 'deny', () => addDoc(collection(guest, 'events/evA/suggestions'), { text: '', guestName: 'Sara', votes: 0, createdAt: now }));
await t(P, 'ospite propone con voti già alti', 'deny', () => addDoc(collection(guest, 'events/evA/suggestions'), { text: 'Brano', guestName: 'Sara', votes: 50, createdAt: now }));
await t(P, 'ospite vota +1', 'ok', () => updateDoc(doc(guest, 'events/evA/suggestions/s1'), { votes: increment(1) }));
await t(P, 'ospite vota +5', 'deny', () => updateDoc(doc(guest, 'events/evA/suggestions/s1'), { votes: increment(5) }));
await t(P, 'ospite cambia il testo di una proposta', 'deny', () => updateDoc(doc(guest, 'events/evA/suggestions/s1'), { text: 'Altro' }));
await t(P, 'ospite elimina una proposta', 'deny', () => deleteDoc(doc(guest, 'events/evA/suggestions/s1')));
await t(P, 'DJ B elimina una proposta di un evento di DJ A', 'deny', () => deleteDoc(doc(djB, 'events/evA/suggestions/s1')));
await t(P, 'DJ A elimina una proposta del proprio evento', 'ok', () => deleteDoc(doc(djA, 'events/evA/suggestions/s1')));

// ── Preventivi online (offers, pagina cliente) ──
const O = 'Preventivi (offers)';
await t(O, 'cliente con il link legge il preventivo', 'ok', () => getDoc(doc(guest, 'offers/tokA')));
await t(O, 'ospite elenca tutti i preventivi', 'deny', () => getDocs(collection(guest, 'offers')));
await t(O, 'DJ A elenca i propri preventivi', 'ok', () => getDocs(query(collection(djA, 'offers'), where('djUid', '==', 'djA'))));
await t(O, 'DJ B elenca i preventivi di DJ A', 'deny', () => getDocs(query(collection(djB, 'offers'), where('djUid', '==', 'djA'))));
await t(O, 'DJ A crea un preventivo proprio', 'ok', () => setDoc(doc(djA, 'offers/tokA_new'), { djUid: 'djA', status: 'open' }));
await t(O, 'DJ A crea un preventivo intestato a DJ B', 'deny', () => setDoc(doc(djA, 'offers/tokX'), { djUid: 'djB', status: 'open' }));
await t(O, 'cliente accetta il preventivo (una volta)', 'ok', () => updateDoc(doc(guest, 'offers/tokA'), { acceptance: { name: 'Cliente' }, clientUpdatedAt: now }));
await t(O, 'cliente accetta di nuovo un preventivo già accettato', 'deny', () => updateDoc(doc(guest, 'offers/tokA_acc'), { acceptance: { name: 'Altro' } }));
await t(O, 'cliente compila il questionario dopo l\'accettazione', 'ok', () => updateDoc(doc(guest, 'offers/tokA_acc'), { questionnaire: { genres: ['pop'] }, clientUpdatedAt: now }));
await t(O, 'cliente cambia il prezzo', 'deny', () => updateDoc(doc(guest, 'offers/tokA'), { total: 1 }));
await t(O, 'cliente accetta un preventivo ritirato', 'deny', () => updateDoc(doc(guest, 'offers/tokA_wd'), { acceptance: { name: 'Cliente' } }));
await t(O, 'DJ A modifica il proprio preventivo', 'ok', () => updateDoc(doc(djA, 'offers/tokA'), { total: 1300 }));
await t(O, 'DJ B modifica un preventivo di DJ A', 'deny', () => updateDoc(doc(djB, 'offers/tokA'), { total: 1 }));
await t(O, 'DJ B elimina un preventivo di DJ A', 'deny', () => deleteDoc(doc(djB, 'offers/tokA_wd')));
await t(O, 'DJ A elimina il proprio preventivo', 'ok', () => deleteDoc(doc(djA, 'offers/tokA_wd')));

// ── Agenda e clienti (bookings) ──
const B = 'Agenda e clienti (bookings)';
await t(B, 'DJ A legge la propria data', 'ok', () => getDoc(doc(djA, 'bookings/bA')));
await t(B, 'DJ B legge una data di DJ A', 'deny', () => getDoc(doc(djB, 'bookings/bA')));
await t(B, 'ospite legge una data', 'deny', () => getDoc(doc(guest, 'bookings/bA')));
await t(B, 'DJ A crea una data propria', 'ok', () => setDoc(doc(djA, 'bookings/bA2'), { djUid: 'djA', date: '2027-01-01', client: 'Cliente' }));
await t(B, 'DJ A crea una data intestata a DJ B', 'deny', () => setDoc(doc(djA, 'bookings/bX'), { djUid: 'djB', date: '2027-01-01' }));
await t(B, 'DJ A modifica la propria data', 'ok', () => updateDoc(doc(djA, 'bookings/bA'), { client: 'Cliente A2' }));
await t(B, 'DJ B modifica una data di DJ A', 'deny', () => updateDoc(doc(djB, 'bookings/bA'), { client: 'X' }));
await t(B, 'DJ B elimina una data di DJ A', 'deny', () => deleteDoc(doc(djB, 'bookings/bA')));
await t(B, 'DJ A elimina la propria data', 'ok', () => deleteDoc(doc(djA, 'bookings/bA2')));

await env.cleanup();

// ── Link karaoke per il PC (senza accesso) ──
const K = 'Link karaoke';
const TOKEN = 'TOKEN_KARAOKE_abcdefghijk';
const exp = ts(6 * 3600e3);
const pc = env.authenticatedContext('anonPC', { firebase: { sign_in_provider: 'anonymous' } }).firestore();
const pc2 = env.authenticatedContext('anonAltro', { firebase: { sign_in_provider: 'anonymous' } }).firestore();
await t(K, 'DJ A crea un link per la propria serata', 'ok', () => setDoc(doc(djA, 'karaokeSessions/' + TOKEN), { djUid: 'djA', eventId: 'evA_open', eventName: 'Evento aperto', expiresAt: exp, createdAt: now }));
await t(K, 'DJ B crea un link per una serata di DJ A', 'deny', () => setDoc(doc(djB, 'karaokeSessions/TOKEN_B_abcdefghijklmn'), { djUid: 'djB', eventId: 'evA_open', expiresAt: exp }));
await t(K, 'link con codice troppo corto', 'deny', () => setDoc(doc(djA, 'karaokeSessions/corto'), { djUid: 'djA', eventId: 'evA_open', expiresAt: exp }));
await t(K, 'link valido più di 2 giorni', 'deny', () => setDoc(doc(djA, 'karaokeSessions/TOKEN_LUNGO_abcdefghijk'), { djUid: 'djA', eventId: 'evA_open', expiresAt: ts(5 * 86400e3) }));
await t(K, 'il PC con il link legge il link', 'ok', () => getDoc(doc(pc, 'karaokeSessions/' + TOKEN)));
await t(K, 'ospite elenca tutti i link', 'deny', () => getDocs(collection(guest, 'karaokeSessions')));
await t(K, 'il PC si registra sul link', 'ok', () => setDoc(doc(pc, 'karaokeDevices/anonPC'), { token: TOKEN, eventId: 'evA_open', expiresAt: exp, createdAt: now }));
await t(K, 'il PC si registra con una scadenza diversa', 'deny', () => setDoc(doc(pc2, 'karaokeDevices/anonAltro'), { token: TOKEN, eventId: 'evA_open', expiresAt: ts(40 * 3600e3), createdAt: now }));
await t(K, 'il PC si registra su un\'altra serata', 'deny', () => setDoc(doc(pc2, 'karaokeDevices/anonAltro'), { token: TOKEN, eventId: 'evB', expiresAt: exp, createdAt: now }));
await t(K, 'il PC segna fatta una richiesta karaoke', 'ok', () => updateDoc(doc(pc, 'events/evA_open/requests/kar1'), { played: true, playedAt: now }));
await t(K, 'il PC salva il video karaoke scelto', 'ok', () => updateDoc(doc(pc, 'events/evA_open/requests/kar1'), { ytId: 'abcdefghijk', ytTitle: 'Volare karaoke' }));
await t(K, 'il PC cambia il titolo di una richiesta', 'deny', () => updateDoc(doc(pc, 'events/evA_open/requests/kar1'), { title: 'Altro' }));
await t(K, 'il PC segna fatta una richiesta per il DJ (non karaoke)', 'deny', () => updateDoc(doc(pc, 'events/evA_open/requests/dj1'), { played: true }));
await t(K, 'il PC elimina una richiesta', 'deny', () => deleteDoc(doc(pc, 'events/evA_open/requests/kar1')));
await t(K, 'un altro PC senza link segna fatta una richiesta', 'deny', () => updateDoc(doc(pc2, 'events/evA_open/requests/kar1'), { played: false }));
await t(K, 'DJ A revoca il link', 'ok', () => deleteDoc(doc(djA, 'karaokeSessions/' + TOKEN)));
await t(K, 'dopo la revoca il PC non segna più nulla', 'deny', () => updateDoc(doc(pc, 'events/evA_open/requests/kar1'), { played: false }));
await t(K, 'DJ B revoca un link di DJ A', 'deny', () => deleteDoc(doc(djB, 'karaokeSessions/LINK_REVOCATO_xxxxxxxxxx')));

// ── Telecomando karaoke ──
const T2 = 'Telecomando karaoke';
await t(T2, 'DJ A manda un comando alla propria serata', 'ok', () => setDoc(doc(djA, 'karaokeControl/evA_open'), { cmd: { t: 'next', seq: 1 } }, { merge: true }));
await t(T2, 'DJ A legge lo stato della propria serata', 'ok', () => getDoc(doc(djA, 'karaokeControl/evA_open')));
await t(T2, 'DJ B comanda una serata di DJ A', 'deny', () => setDoc(doc(djB, 'karaokeControl/evA_open'), { cmd: { t: 'stop', seq: 2 } }, { merge: true }));
await t(T2, 'ospite senza accesso legge lo stato', 'deny', () => getDoc(doc(guest, 'karaokeControl/evA_open')));
await t(T2, 'campo non previsto', 'deny', () => setDoc(doc(djA, 'karaokeControl/evA_open'), { altro: 1 }, { merge: true }));

// ── Memoria delle canzoni ──
const MC = 'Memoria canzoni karaoke';
const cacheDoc = { title: 'Volare', artist: 'Modugno', ytId: 'abcdefghijk', ytTitle: 'Volare karaoke', cands: [{ id: 'abcdefghijk', title: 'Volare karaoke', channel: 'X' }], preferred: false, updatedAt: now };
await t(MC, 'DJ A salva una canzone in memoria', 'ok', () => setDoc(doc(djA, 'karaokeCache/volare__modugno'), cacheDoc));
await t(MC, 'DJ B legge la memoria', 'ok', () => getDoc(doc(djB, 'karaokeCache/volare__modugno')));
await t(MC, 'ospite senza accesso legge la memoria', 'deny', () => getDoc(doc(guest, 'karaokeCache/volare__modugno')));
await t(MC, 'utente anonimo senza link scrive la memoria', 'deny', () => setDoc(doc(pc2, 'karaokeCache/x__y'), cacheDoc));
await t(MC, 'video YouTube non valido', 'deny', () => setDoc(doc(djA, 'karaokeCache/volare__modugno'), { ...cacheDoc, ytId: 'corto' }));
await t(MC, 'campo non previsto', 'deny', () => setDoc(doc(djA, 'karaokeCache/volare__modugno'), { ...cacheDoc, altro: 1 }));

const fails = results.filter((r) => !r.pass);
let group = '';
for (const r of results) {
  if (r.group !== group) { group = r.group; console.log('\n## ' + group); }
  console.log(`${r.pass ? 'PASS' : 'FAIL'}  [atteso ${r.expect === 'ok' ? 'consentito' : 'negato'}]  ${r.name}${r.err ? '  → ' + r.err : ''}`);
}
console.log(`\n${results.length - fails.length}/${results.length} test superati`);
process.exit(fails.length ? 1 : 0);
