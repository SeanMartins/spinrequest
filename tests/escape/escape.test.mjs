// I testi scritti dagli ospiti devono comparire come testo, mai come HTML.
// Le funzioni di disegno vengono lette da index.html e guest.html e girate con un DOM finto.
// Esecuzione: node --test tests/escape/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leggi = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const INDEX = leggi('index.html'), GUEST = leggi('guest.html');
const funzione = (src, firma) => {
  const i = src.indexOf(firma);
  assert.ok(i >= 0, `non trovata: ${firma}`);
  return src.slice(i, src.indexOf('\n}\n', i) + 2);
};
const riga = (src, inizio) => {
  const i = src.indexOf(inizio);
  assert.ok(i >= 0, `non trovata: ${inizio}`);
  return src.slice(i, src.indexOf('\n', i));
};

const XSS = '<img src=x onerror=alert(1)>';
const ID_CATTIVO = "x');alert(1);('";
const ESCAPATO = '&lt;img src=x onerror=alert(1)&gt;';
const decodifica = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function dom() {
  const el = {};
  const get = id => (el[id] ||= { innerHTML: '', textContent: '', style: {} });
  return { el, $: get, document: { getElementById: get } };
}

// Ogni onclick deve essere JavaScript valido e passare l'id così com'è (niente codice iniettato)
function controllaOnclick(html, attesi) {
  const chiamate = [];
  const onclick = [...html.matchAll(/onclick="([^"]*)"/g)].map(m => decodifica(m[1]));
  for (const codice of onclick) {
    const nomi = ['playReq', 'deleteReq', 'voteSuggestion', 'addToPlaylist', 'alert', 'event'];
    const fn = new Function(...nomi, codice);
    fn(...nomi.map(n => n === 'event' ? { stopPropagation() {} } : (...a) => chiamate.push([n, ...a])));
  }
  assert.ok(!chiamate.some(c => c[0] === 'alert'), 'un onclick ha eseguito codice iniettato');
  for (const [nome, arg] of attesi) assert.ok(chiamate.some(c => c[0] === nome && c[1] === arg), `${nome} non chiamato con l'argomento originale`);
}

test('coda del DJ: titolo, artista e nome ospite con HTML compaiono come testo', () => {
  const d = dom();
  const codice = [riga(INDEX, 'const esc = s =>'), riga(INDEX, 'const safeUrl = u =>'), funzione(INDEX, 'function renderRequests(reqs){')].join('\n');
  const render = new Function('$', 't', 'document', codice + '\nreturn renderRequests;')(d.$, k => k, d.document);
  render([
    { id: ID_CATTIVO, title: XSS, artist: XSS, guestName: XSS, tip: '<b>5</b>', thumb: 'javascript:alert(1)', played: false },
    { id: 'ok', title: 'Normale', artist: 'A', guestName: 'G', thumb: 'https://is1-ssl.mzstatic.com/x.jpg', played: true },
  ]);
  const h = d.el['requests-list'].innerHTML;
  assert.ok(!h.includes('<img src=x'), 'HTML dell\'ospite non escapato nella coda');
  assert.ok(!h.includes('<b>5</b>'), 'mancia non escapata');
  assert.ok(!h.includes('javascript:'), 'immagine con link non https');
  assert.equal(h.split(ESCAPATO).length - 1, 3, 'titolo, artista e nome devono comparire come testo');
  assert.ok(h.includes('src="https://is1-ssl.mzstatic.com/x.jpg"'), 'le immagini https restano');
  controllaOnclick(h, [['playReq', ID_CATTIVO], ['deleteReq', ID_CATTIVO]]);
});

test('proposte nella pagina del DJ: testo e nome con HTML compaiono come testo', async () => {
  const d = dom();
  const sugg = [{ id: ID_CATTIVO, text: XSS + "'); alert(1); ('", guestName: XSS, votes: 2 }];
  const DB = { collection: () => ({ doc: () => ({ collection: () => ({ orderBy: () => ({ get: async () => ({ docs: sugg.map(s => ({ id: s.id, data: () => s })) }) }) }) }) }) };
  const codice = [riga(INDEX, 'const esc = s =>'), funzione(INDEX, 'async function loadDjSuggestions() {')].join('\n');
  await new Function('DB', 'currentEvent', 'document', codice + '\nreturn loadDjSuggestions;')(DB, { id: 'ev1' }, d.document)();
  const h = d.el['dj-suggestions-list'].innerHTML;
  assert.ok(!h.includes('<img src=x'), 'HTML della proposta non escapato');
  assert.ok(h.includes(ESCAPATO));
  controllaOnclick(h, [['addToPlaylist', sugg[0].text]]);
});

test('proposte nella pagina ospiti (anche nella copia dentro index.html)', () => {
  const s = { id: ID_CATTIVO, text: XSS, guestName: XSS, votes: '<i>1</i>' };
  const storage = { getItem: () => '{}' };
  // guest.html
  let d = dom();
  let codice = [funzione(GUEST, 'function esc(s){'), funzione(GUEST, 'function renderSuggestions(suggs) {')].join('\n');
  new Function('$', 'currentEvent', 'localStorage', codice + '\nreturn renderSuggestions;')(d.$, { id: 'ev1' }, storage)([s]);
  let h = d.el['suggestions-list'].innerHTML;
  assert.ok(!h.includes('<img src=x') && !h.includes('<i>1</i>'), 'guest.html: proposta non escapata');
  assert.equal(h.split(ESCAPATO).length - 1, 2);
  controllaOnclick(h, [['voteSuggestion', ID_CATTIVO]]);
  // index.html
  d = dom();
  codice = [riga(INDEX, 'const esc = s =>'), funzione(INDEX, 'function renderGuestSuggestions(suggs, eventId) {')].join('\n');
  new Function('document', 'localStorage', codice + '\nreturn renderGuestSuggestions;')(d.document, storage)([s], 'ev1');
  h = d.el['guest-suggestions-list'].innerHTML;
  assert.ok(!h.includes('<img src=x'), 'index.html: proposta non escapata');
  controllaOnclick(h, [['voteSuggestion', ID_CATTIVO]]);
});

test('risultati di ricerca nella pagina ospiti: testi escapati, immagini e anteprime solo https', () => {
  const d = dom();
  const codice = [funzione(GUEST, 'function esc(s){'), funzione(GUEST, 'function safeUrl(u){'), funzione(GUEST, 'function renderResults(tracks){')].join('\n');
  const w = {};
  new Function('$', 'window', codice + '\nreturn renderResults;')(d.$, w)([
    { trackName: XSS, artistName: XSS, collectionName: XSS, artworkUrl60: '" onerror="alert(1)', previewUrl: "javascript:alert('x')" },
    { trackName: 'Ok', artistName: 'B', artworkUrl60: 'https://is1-ssl.mzstatic.com/a.jpg', previewUrl: 'https://audio-ssl.itunes.apple.com/p.m4a' },
  ]);
  const h = d.el['search-results'].innerHTML;
  assert.ok(!h.includes('<img src=x') && !h.includes('onerror="alert'), 'risultato di ricerca non escapato');
  assert.equal(h.split(ESCAPATO).length - 1, 3);
  assert.ok(!h.includes('javascript:'), 'anteprima non https');
  assert.ok(h.includes('src="https://is1-ssl.mzstatic.com/a.jpg"'));
  assert.equal((h.match(/playPreview\(/g) || []).length, 1, 'solo l\'anteprima https ha il pulsante');
});
