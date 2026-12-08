// Prova automatica del karaoke (regia + schermo) senza rete: Firebase, YouTube e QR sono finti.
// Avvio: node tests/karaoke/karaoke.test.mjs   (serve Playwright con Chromium)
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const results = [];
const ok = (name, cond, extra = '') => { results.push({ name, pass: !!cond, extra }); };

// ── 1. Punteggio della ricerca karaoke (api/karaoke.js) ──
{
  process.env.YT_API_KEY = 'test';
  const items = [
    { id: { videoId: 'OFFICIAL0001' }, snippet: { title: 'Adele - Hello (Official Music Video)', channelTitle: 'AdeleVEVO', thumbnails: {} } },
    { id: { videoId: 'SINGKING001' }, snippet: { title: 'Adele - Hello (Karaoke Version)', channelTitle: 'Sing King', thumbnails: {} } },
    { id: { videoId: 'REACTION001' }, snippet: { title: 'Hello karaoke reaction', channelTitle: 'Someone', thumbnails: {} } },
    { id: { videoId: 'OTHERSONG01' }, snippet: { title: 'When We Were Young - Adele (Karaoke Songs With Lyrics)', channelTitle: 'Musisi Karaoke', thumbnails: {} } },
    { id: { videoId: 'RANDOMKAR01' }, snippet: { title: 'Hello - Adele | Karaoke con testo', channelTitle: 'Basi Karaoke Italia', thumbnails: {} } },
  ];
  global.fetch = async () => ({ ok: true, json: async () => ({ items }) });
  const mod = await import(ROOT + 'api/karaoke.js');
  const res = await mod.default(new Request('https://x/api/karaoke?title=Hello&artist=Adele'));
  const data = await res.json();
  ok('api: in cima una versione karaoke di un canale karaoke', ['SINGKING001', 'RANDOMKAR01'].includes(data.results[0].id), data.results.map((r) => r.id).join(','));
  ok('api: video ufficiale non in cima', data.results[0].id !== 'OFFICIAL0001');
  ok('api: un altro brano dello stesso artista non sta sopra le versioni giuste', data.results.findIndex((r) => r.id === 'OTHERSONG01') > 1, data.results.map((r) => r.id).join(','));
  ok('api: reaction in fondo', data.results[data.results.length - 1].id === 'REACTION001' || data.results.at(-1).id === 'OFFICIAL0001');
  delete process.env.YT_API_KEY;
  const res2 = await mod.default(new Request('https://x/api/karaoke?title=Hello'));
  ok('api: senza chiave risponde no-key', res2.status === 503 && (await res2.json()).error === 'no-key');
  global.fetch = async () => ({ ok: false, json: async () => ({ error: { errors: [{ reason: 'quotaExceeded' }] } }) });
  process.env.YT_API_KEY = 'test';
  const res3 = await mod.default(new Request('https://x/api/karaoke?title=Hello'));
  ok('api: quota finita = 429', res3.status === 429);
}

// ── 2. Regia + schermo nel browser ──
const FAKE_FIREBASE = `
(function(){
  // Archivio finto per percorso: 'events/ev1', 'events/ev1/requests/r1', 'karaokeSessions/T'...
  const store = window.__store = {};
  const put = (p, d) => { store[p] = JSON.parse(JSON.stringify(d)); };
  put('djs/dj1', { djName: 'DjSeanMartins', instagram: 'https://www.instagram.com/djseanmartins/' });
  put('events/ev1', { djUid: 'dj1', name: 'Festa', code: 'KAR123', active: true, createdAt: '2026-12-08T20:00:00Z' });
  put('events/ev1/requests/r1', { kind: 'karaoke', title: 'Hello', artist: 'Adele', guestName: 'Giulia', played: false, createdAt: '2026-12-08T21:00:00Z' });
  put('events/ev1/requests/r2', { kind: 'karaoke', title: 'Wonderwall', artist: 'Oasis', guestName: 'Gruppo Ufficio', played: false, createdAt: '2026-12-08T21:01:00Z', ytId: 'SAVEDWONDER' });
  put('events/ev1/requests/rDJ', { title: 'Levitating', artist: 'Dua Lipa', guestName: 'Marco', played: false, createdAt: '2026-12-08T20:45:00Z' });
  put('events/ev1/requests/r3', { kind: 'karaoke', title: 'Bohemian Rhapsody', artist: 'Queen', guestName: '', played: true, createdAt: '2026-12-08T20:30:00Z' });
  if (window.__seedStore) Object.assign(store, JSON.parse(JSON.stringify(window.__seedStore)));
  window.__updates = []; window.__added = [];
  const params = new URLSearchParams(location.search);
  const anon = !!params.get('t');
  const user = anon ? { uid: 'anonPC', isAnonymous: true } : { uid: window.__uid || 'dj1', isAnonymous: false };
  const listeners = [];
  const isTs = (v) => v && typeof v === 'object' && '__ts' in v;
  function wrap(v){ if (Array.isArray(v)) return v.map(wrap); if (isTs(v)) return { toDate: () => new Date(v.__ts), __ts: v.__ts }; if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = wrap(v[k]); return o; } return v; }
  function plain(v){ if (v && v.toDate) return { __ts: v.toDate().getTime() }; if (v && typeof v === 'object' && !Array.isArray(v)) { const o = {}; for (const k in v) o[k] = plain(v[k]); return o; } return v; }
  function snapDoc(path){ const id = path.split('/').pop(); const d = store[path]; return { id, exists: !!d, data: () => d ? wrap(d) : undefined }; }
  function children(coll){ return Object.keys(store).filter((k) => k.startsWith(coll + '/') && k.slice(coll.length + 1).indexOf('/') < 0); }
  function notify(){ listeners.forEach((l) => l.cb(l.make())); }
  window.__notify = notify;
  function query(coll, filters){
    const run = () => { const docs = children(coll).filter((k) => filters.every(([f, op, v]) => op === '==' ? store[k][f] === v : true)).map(snapDoc); return { empty: !docs.length, docs }; };
    const q = { where(f, op, v){ return query(coll, filters.concat([[f, op, v]])); }, limit(){ return q; }, orderBy(){ return q; },
      get: async () => run(),
      onSnapshot(cb){ const l = { make: run, cb }; listeners.push(l); setTimeout(() => cb(run()), 0); return () => {}; },
      doc(id){ return docRef(coll + '/' + id); },
      add: async (data) => { const id = 'g' + Date.now() + Math.random().toString(36).slice(2, 5); put(coll + '/' + id, plain(data)); window.__added.push(data); setTimeout(notify, 0); return { id }; } };
    return q;
  }
  function docRef(path){ return {
    get: async () => snapDoc(path),
    set: async (data, opts) => { if (opts && opts.merge && store[path]) Object.assign(store[path], plain(data)); else put(path, plain(data)); setTimeout(notify, 0); },
    update: async (data) => { window.__updates.push({ rid: path.split('/').pop(), path, data }); Object.assign(store[path], plain(data)); setTimeout(notify, 0); },
    delete: async () => { delete store[path]; setTimeout(notify, 0); },
    onSnapshot(cb){ const l = { make: () => snapDoc(path), cb }; listeners.push(l); setTimeout(() => cb(snapDoc(path)), 0); return () => {}; },
    collection(name){ return query(path + '/' + name, []); },
  }; }
  window.firebase = {
    initializeApp(){},
    auth: Object.assign(function(){ return window.__auth || (window.__auth = { currentUser: anon ? null : user,
      onAuthStateChanged(cb){ const self = this; setTimeout(() => cb(self.currentUser), 0); return () => {}; },
      setPersistence: async () => {},
      signInWithEmailAndPassword: async () => {},
      async signInAnonymously(){ this.currentUser = user; window.__anonSignIn = true; return { user }; } }); }, { Auth: { Persistence: { SESSION: 'session' } } }),
    firestore: Object.assign(function(){ return { collection(name){ return query(name, []); } }; }, {
      Timestamp: { fromDate: (d) => ({ toDate: () => d }) }, FieldValue: { increment: (n) => n } }),
  };
})();`;

const FAKE_YT = `
window.__yt = { loaded: [], state: -1 };
window.YT = { PlayerState: { ENDED:0, PLAYING:1, PAUSED:2 }, Player: function(el, opts){
  const p = this; window.__player = p; window.__ytOpts = opts;
  p.loadVideoById = (o)=>{ window.__yt.loaded.push(o.videoId); window.__yt.state = 1;
    if (o.videoId === 'BROKENVIDEO') return setTimeout(()=>opts.events.onError({data:150}),50);
    setTimeout(()=>opts.events.onStateChange({data:1}),50); };
  p.playVideo = ()=>{ window.__yt.state=1; opts.events.onStateChange({data:1}); };
  p.pauseVideo = ()=>{ window.__yt.state=2; opts.events.onStateChange({data:2}); };
  p.stopVideo = ()=>{ window.__yt.state=-1; };
  p.setVolume = (v)=>{ window.__yt.vol = v; }; p.unMute = ()=>{};
  p.getCurrentTime = ()=>42; p.getDuration = ()=>200; p.getPlayerState = ()=>window.__yt.state; p.seekTo = ()=>{};
  window.__end = ()=>{ window.__yt.state = 0; opts.events.onStateChange({data:0}); };
  setTimeout(()=>opts.events.onReady(),10);
}};
setTimeout(()=>window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady(),0);`;

const FAKE_QR = `window.QRCode = function(el, o){ el.dataset.qr = o.text; el.appendChild(document.createElement('canvas')); }; window.QRCode.CorrectLevel = { M: 0 };`;

const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html' : 'application/javascript' });
  fs.createReadStream(f).pipe(res);
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch();
const ctx = await browser.newContext();
const errors = [];
// Playwright prova le rotte dall'ultima registrata: quella generica va prima
await ctx.route(/gstatic\.com\/firebasejs\//, (r) => r.fulfill({ body: '', contentType: 'application/javascript' }));
await ctx.route(/gstatic\.com\/firebasejs\/.*app-compat/, (r) => r.fulfill({ body: FAKE_FIREBASE, contentType: 'application/javascript' }));
await ctx.route(/youtube\.com\/iframe_api/, (r) => r.fulfill({ body: FAKE_YT, contentType: 'application/javascript' }));
await ctx.route(/cdnjs\.cloudflare\.com/, (r) => r.fulfill({ body: FAKE_QR, contentType: 'application/javascript' }));
await ctx.route(/i\.ytimg\.com/, (r) => r.fulfill({ status: 204, body: '' }));
let apiCalls = [];
await ctx.route(/\/api\/karaoke/, (r) => {
  const u = new URL(r.request().url()); apiCalls.push(u.searchParams.get('title'));
  const t = u.searchParams.get('title');
  const results = t === 'Hello'
    ? [{ id: 'BROKENVIDEO', title: 'Hello karaoke (bloccato)', channel: 'X' }, { id: 'HELLOKARAOK', title: 'Adele - Hello (Karaoke)', channel: 'Sing King' }]
    : [{ id: 'ALT' + t.slice(0, 8).replace(/\W/g, '').padEnd(8, 'x'), title: t + ' karaoke', channel: 'KaraFun' }];
  r.fulfill({ body: JSON.stringify({ results }), contentType: 'application/json' });
});
ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(p.url() + ' ' + e.message)));

const regia = await ctx.newPage();
regia.on('pageerror', (e) => errors.push('regia ' + e.message));
await regia.goto(base + '/karaoke.html');
await regia.waitForSelector('.req');
const rows = await regia.$$eval('.req', (els) => els.map((e) => e.querySelector('.who').textContent));
ok('regia: ordine di arrivo, solo richieste karaoke (quella per il DJ non compare)', rows.join('|') === 'Ospite|Giulia|Gruppo Ufficio', rows.join('|'));
ok('regia: fatta in verde', await regia.$eval('.req.done .who', (e) => e.textContent) === 'Ospite');
ok('regia: conteggio', (await regia.textContent('#q-count')).includes('2 da fare'));
await regia.waitForTimeout(300);
ok('regia: prepara in anticipo le prossime (r1, r2 già pronta)', apiCalls.includes('Hello'), apiCalls.join(','));

// Apertura schermo
const [screen] = await Promise.all([ctx.waitForEvent('page'), regia.click('#open-scr')]);
await screen.waitForLoadState();
await regia.waitForFunction(() => document.getElementById('scr-txt').textContent === 'Schermo collegato', null, { timeout: 5000 });
ok('schermo: collegato', true);
await screen.waitForFunction(() => document.getElementById('qr-idle').dataset.qr, null, { timeout: 3000 });
const qr = await screen.$eval('#qr-idle', (e) => e.dataset.qr);
ok('schermo: QR punta alla pagina ospiti karaoke', qr.endsWith('/guest.html?e=KAR123&k=1'), qr);
ok('schermo: prossimo cantante = Giulia', (await screen.textContent('#next-who')) === 'Giulia');
ok('schermo: mostra la posizione nella coda (1/2)', (await screen.textContent('#next-lbl')).includes('1/2'));
await screen.waitForFunction(() => document.getElementById('next-who').textContent === 'Gruppo Ufficio', null, { timeout: 12000 });
ok('schermo: a schermo fermo le richieste in coda si alternano', (await screen.textContent('#next-lbl')).includes('2/2'));

// Clic su Giulia: il primo video è bloccato → passa al secondo da solo
await regia.click('.req:nth-child(2)');
await screen.waitForFunction(() => window.__yt.loaded.includes('HELLOKARAOK'), null, { timeout: 4000 });
const loaded = await screen.evaluate(() => window.__yt.loaded);
ok('schermo: video bloccato saltato, parte la versione successiva', loaded.join(',') === 'BROKENVIDEO,HELLOKARAOK', loaded.join(','));
await screen.waitForFunction(() => document.body.classList.contains('playing'));
ok('schermo: in riproduzione', true);
ok('schermo: nome del cantante sul video', (await screen.textContent('#singer')).includes('Giulia'));
ok('schermo: riquadro QR visibile sul video', await screen.$eval('#qr-box', (e) => getComputedStyle(e).display) === 'flex');
await regia.waitForFunction(() => document.getElementById('t-dur').textContent === '3:20', null, { timeout: 3000 });
ok('regia: avanzamento dal player', (await regia.textContent('#t-cur')) === '0:42');
ok('regia: riga in onda evidenziata', (await regia.$eval('.req.now .who', (e) => e.textContent)) === 'Giulia');
if (process.env.SHOT) { await regia.setViewportSize({ width: 1440, height: 860 }); await screen.setViewportSize({ width: 1280, height: 720 }); await regia.screenshot({ path: process.env.SHOT + '/regia.png' }); await screen.evaluate(() => document.body.classList.replace('playing', 'idle')); await screen.waitForTimeout(600); await screen.screenshot({ path: process.env.SHOT + '/schermo-attesa.png' }); await screen.evaluate(() => document.body.classList.replace('idle', 'playing')); await screen.waitForTimeout(600); await screen.screenshot({ path: process.env.SHOT + '/schermo-video.png' }); }
if (process.env.SHOT) { for (const [n, w, h] of [['verticale', 1080 / 2, 1920 / 2], ['telefono', 390, 844], ['ultrawide', 1720, 720]]) { await screen.setViewportSize({ width: Math.round(w), height: Math.round(h) }); await screen.evaluate(() => document.body.classList.replace('playing', 'idle')); await screen.waitForTimeout(400); await screen.screenshot({ path: process.env.SHOT + '/schermo-' + n + '.png' }); await screen.evaluate(() => document.body.classList.replace('idle', 'playing')); } await screen.setViewportSize({ width: 1280, height: 720 }); }
for (const [w, h] of [[390, 844], [1080, 1920], [1720, 720], [1280, 720]]) {
  await screen.setViewportSize({ width: w, height: h });
  const fit = await screen.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, w: innerWidth, h: innerHeight,
    qr: (() => { const r = document.querySelector('.idle-qr .qr').getBoundingClientRect(); return r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; })() }));
  ok('schermo ' + w + 'x' + h + ': tutto dentro lo schermo, QR visibile', fit.sw <= fit.w + 1 && fit.qr, JSON.stringify(fit));
}
await screen.setViewportSize({ width: 1280, height: 720 });
ok('schermo: prossimo diventa Gruppo Ufficio', (await screen.textContent('#next-who')) === 'Gruppo Ufficio');

// Lingua e posizione QR
await regia.selectOption('#c-lang', 'de');
await regia.selectOption('#c-pos', 'tl');
await screen.waitForFunction(() => document.getElementById('qr-box').className === 'tl');
ok('schermo: testo QR in tedesco', (await screen.textContent('#cap-small')) === 'Scannen und Song wünschen');
await regia.selectOption('#c-theme', 'xmas-horror');
await screen.waitForFunction(() => document.getElementById('kicker').textContent.includes('Horror'));
ok('schermo: tema Natale horror attivo', (await screen.textContent('#kicker')).includes('Xmas Horror') && (await screen.$$('#lights .bulb')).length === 22);
if (process.env.SHOT) { await screen.evaluate(() => document.body.classList.replace('playing', 'idle')); await screen.waitForTimeout(800); await screen.screenshot({ path: process.env.SHOT + '/schermo-natale-horror.png' }); await screen.evaluate(() => document.body.classList.replace('idle', 'playing')); }
await regia.selectOption('#c-theme', 'inferno');
await screen.waitForFunction(() => document.getElementById('kicker').textContent.includes('Hell'));
ok('schermo: tema Natale all\'Inferno attivo', (await screen.textContent('#kicker')).includes('Hell') && (await screen.$$('#flames')).length === 1);
if (process.env.SHOT) { await screen.evaluate(() => document.body.classList.replace('playing', 'idle')); await screen.waitForTimeout(1500); await screen.screenshot({ path: process.env.SHOT + '/schermo-inferno.png' }); await screen.evaluate(() => document.body.classList.replace('idle', 'playing')); }
// Genera tema da descrizione
await regia.click('#th-gen summary');
await regia.fill('#tg-desc', 'Halloween con viola e verde');
await regia.click('#tg-go');
await screen.waitForFunction(() => document.getElementById('kicker').textContent.includes('Halloween'));
const grad = await screen.evaluate(() => document.body.style.getPropertyValue('--t-grad'));
ok('genera tema: da "Halloween con viola e verde" → tema Halloween con i colori chiesti', grad.includes('#9b4dff') && grad.includes('#1fd15a'), grad);
if (process.env.SHOT) { await screen.evaluate(() => document.body.classList.replace('playing', 'idle')); await screen.waitForTimeout(800); await screen.screenshot({ path: process.env.SHOT + '/schermo-generato.png' }); await regia.screenshot({ path: process.env.SHOT + '/regia-genera.png', fullPage: true }); await screen.evaluate(() => document.body.classList.replace('idle', 'playing')); }
await regia.fill('#tg-name', 'Halloween viola');
await regia.click('#tg-save');
ok('genera tema: salvato tra "I miei temi"', (await regia.$$eval('#c-theme optgroup option', (o) => o.map((x) => x.textContent))).includes('Halloween viola'));
await regia.selectOption('#c-theme', 'standard');
await screen.waitForFunction(() => !document.body.classList.contains('themed'));
ok('schermo: QR con lingua', (await screen.$eval('#qr-small', (e) => e.dataset.qr)).endsWith('&k=1&lang=de'));

// Fine del brano → Giulia diventa verde
await screen.evaluate(() => window.__end());
await regia.waitForFunction(() => window.__updates.some((u) => u.rid === 'r1' && u.data.played === true), null, { timeout: 3000 });
ok('regia: a fine brano la richiesta è segnata fatta', true);
await regia.waitForFunction(() => document.querySelectorAll('.req.done').length === 2);
ok('regia: due righe verdi', true);
ok('schermo: torna in attesa', await screen.evaluate(() => document.body.classList.contains('idle')));

// Prossima (tasto N): parte Wonderwall con il video già salvato
await regia.keyboard.press('n');
await screen.waitForFunction(() => window.__yt.loaded.includes('SAVEDWONDER'), null, { timeout: 3000 });
ok('regia: N fa partire la prossima con il video salvato', true);
// Spunta manuale: rimettere da fare una richiesta fatta
await regia.click('.req:nth-child(1) .mark');
await regia.waitForFunction(() => window.__updates.some((u) => u.rid === 'r3' && u.data.played === false));
ok('regia: clic sul pallino verde la rimette da fare', true);

// Link incollato a mano
await regia.fill('#manual-url', 'https://www.youtube.com/watch?v=MANUALLINK1&t=3');
await regia.click('#manual-go');
await screen.waitForFunction(() => window.__yt.loaded.includes('MANUALLINK1'), null, { timeout: 3000 });
ok('regia: link YouTube incollato a mano', true);
const memHello = await regia.evaluate(() => window.__store['karaokeCache/hello__adele']);
ok('memoria canzoni: la ricerca di Hello viene salvata', memHello && memHello.cands.length >= 1, JSON.stringify(memHello));
await regia.waitForFunction(() => { const m = window.__store['karaokeCache/wonderwall__oasis']; return m && m.ytId === 'MANUALLINK1'; }, null, { timeout: 3000 }).catch(() => {});
const memW = await regia.evaluate(() => window.__store['karaokeCache/wonderwall__oasis']);
ok('memoria canzoni: il link scelto dal DJ diventa la versione preferita', memW && memW.ytId === 'MANUALLINK1' && memW.preferred === true, JSON.stringify(memW));
{ const calls = apiCalls.length;
  const r = await regia.evaluate(async () => { return await findKaraoke({ title: 'Hello', artist: 'Adele' }); });
  ok('memoria canzoni: la seconda volta niente ricerca su YouTube', r.cached === true && apiCalls.length === calls, JSON.stringify({ cached: r.cached, calls: apiCalls.length - calls })); }

// ── Telecomando via Firebase ──
// 1) il PC con lo schermo (regia) pubblica lo stato ed esegue i comandi arrivati
await regia.waitForFunction(() => window.__store['karaokeControl/ev1'] && window.__store['karaokeControl/ev1'].hub, null, { timeout: 6000 });
ok('telecomando: il PC della sala pubblica lo stato', true);
const nLoaded = await screen.evaluate(() => window.__yt.loaded.length);
await regia.evaluate(() => { const d = window.__store['karaokeControl/ev1']; d.cmd = { t: 'play-rid', rid: 'r2', seq: Date.now() + 5 }; window.__notify(); });
await screen.waitForFunction((n) => window.__yt.loaded.length > n, nLoaded, { timeout: 4000 });
ok('telecomando: il PC esegue il comando arrivato da Firebase (parte la richiesta scelta)', true);
await regia.waitForFunction(() => { const h = window.__store['karaokeControl/ev1'].hub; return h && h.now && h.now.rid === 'r2'; }, null, { timeout: 5000 });
ok('telecomando: lo stato pubblicato dice cosa è in onda', true);
// 2) un telefono senza schermo: vede lo stato del PC e manda comandi invece di eseguirli
{ const tel = await ctx.newPage(); await tel.setViewportSize({ width: 390, height: 844 });
  // il telefono è un altro dispositivo: non vede lo schermo del PC attraverso il canale del browser
  await tel.addInitScript(() => { window.BroadcastChannel = class { postMessage() {} close() {} }; });
  await tel.goto(base + '/karaoke.html'); await tel.waitForSelector('.req');
  await tel.evaluate(() => { window.__store['karaokeControl/ev1'] = { hub: { at: Date.now(), st: 'playing', time: 30, dur: 200, vol: 80, now: { rid: 'r2', id: 'SAVEDWONDER', title: 'Wonderwall', artist: 'Oasis', singer: 'Gruppo Ufficio', channel: '', ci: 0, cands: [{ id: 'SAVEDWONDER', title: 'Wonderwall karaoke', channel: 'X' }] } } }; window.__notify(); });
  await tel.waitForFunction(() => document.getElementById('scr-txt').textContent.includes('Telecomando'), null, { timeout: 4000 });
  ok('telefono: riconosce il PC della sala e passa in modalità telecomando', (await tel.textContent('#now-who')).includes('Gruppo Ufficio') && (await tel.textContent('#t-cur')) === '0:30');
  await tel.click('#b-next');
  await tel.waitForTimeout(200);
  const cmd = await tel.evaluate(() => window.__store['karaokeControl/ev1'].cmd);
  ok('telefono: "Prossima" diventa un comando per il PC (non suona sul telefono)', cmd && cmd.t === 'next' && !(await tel.evaluate(() => window.__yt)), JSON.stringify(cmd));
  await tel.click('.req:nth-child(2)');
  await tel.waitForTimeout(200);
  const cmd2 = await tel.evaluate(() => window.__store['karaokeControl/ev1'].cmd);
  ok('telefono: toccare una richiesta la fa partire sul PC', cmd2 && cmd2.t === 'play-rid' && cmd2.rid === 'r1', JSON.stringify(cmd2));
  await tel.close(); }

// Spegnimento
await regia.click('#power');
ok('regia: spento', await regia.$eval('#offscreen', (e) => !e.classList.contains('hidden')));
await regia.waitForTimeout(300);
ok('schermo: chiuso o spento', screen.isClosed() || await screen.$eval('#off', (e) => e.classList.contains('on')));

ok('nessun errore JavaScript', errors.length === 0, errors.join(' | '));

// ── App per Windows (ponte srApp simulato) ──
{ const ap = await ctx.newPage();
  await ap.addInitScript(() => { window.__appCalls = []; window.srApp = { info: async () => ({ app: true, licenza: { cliente: 'Prova', giorni: 3 } }), salvaLicenza: async () => ({ ok: true }), salvaLink: async (l) => { window.__appCalls.push(['link', l]); return { ok: /karaoke\.html\?t=/.test(l) }; }, apriSchermo: async (u) => { window.__appCalls.push(['schermo', u]); }, esci: async () => { window.__appCalls.push(['esci']); } }; });
  await ap.goto(base + '/karaoke.html'); await ap.waitForSelector('.req');
  await ap.click('#open-scr');
  const calls = await ap.evaluate(() => window.__appCalls);
  ok('app: "Apri schermo" chiede all\'app di aprirlo sul 2° monitor (niente popup)', calls.some((c) => c[0] === 'schermo' && c[1].endsWith('/karaoke-schermo.html')), JSON.stringify(calls));
  await ap.click('#power');
  ok('app: spento → pulsante "Chiudi l\'app"', await ap.isVisible('#off-quit') && !(await ap.isVisible('#off-back')));
  await ap.click('#off-quit');
  ok('app: "Chiudi l\'app" chiude l\'app', (await ap.evaluate(() => window.__appCalls)).some((c) => c[0] === 'esci'));
  ok('app: avviso licenza in scadenza', (await ap.textContent('#toast')).includes('3 giorni'));
  await ap.close(); }

// ── Pagina licenze (solo DjSeanMartins) ──
{ const lp = await ctx.newPage(); await lp.setViewportSize({ width: 390, height: 844 });
  await lp.goto(base + '/licenze.html'); await lp.waitForTimeout(300);
  ok('licenze: un altro DJ non vede la pagina', await lp.isVisible('#noadmin') && !(await lp.isVisible('#main')));
  await lp.addInitScript(() => { window.__uid = 'mkLIvGmW6NZ2QZHHj0vIhDtddYk1'; });
  await lp.goto(base + '/licenze.html'); await lp.waitForSelector('#main:not(.hidden)');
  await lp.fill('#n-cliente', 'Radisson Blu'); await lp.selectOption('#n-durata', '30'); await lp.click('#n-crea');
  await lp.waitForFunction(() => /^KAR-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(document.getElementById('n-code').textContent));
  const code = await lp.textContent('#n-code');
  const lic = await lp.evaluate((c) => window.__store['karaokeLicenses/' + c], code);
  ok('licenze: crea un codice KAR-XXXX-XXXX-XXXX per il cliente, 30 giorni', lic && lic.client === 'Radisson Blu' && lic.active === true && Math.abs(lic.expiresAt.__ts - Date.now() - 30 * 86400e3) < 60e3, code);
  await lp.waitForSelector('.lic');
  if (process.env.SHOT) await lp.screenshot({ path: process.env.SHOT + '/licenze.png', fullPage: true });
  await lp.click('.lic .acts button:nth-child(3)');
  await lp.waitForFunction((c) => window.__store['karaokeLicenses/' + c].expiresAt.__ts > Date.now() + 55 * 86400e3, code);
  ok('licenze: +30 giorni allunga la scadenza', true);
  await lp.click('.lic .acts button:nth-child(4)');
  await lp.waitForFunction((c) => window.__store['karaokeLicenses/' + c].active === false, code);
  ok('licenze: disattiva', true);
  await lp.close(); }

// ── 3. Pagina ospiti in modalità karaoke ──
const g = await ctx.newPage();
await g.goto(base + '/guest.html?e=KAR123&k=1&lang=it');
await g.waitForTimeout(300);
ok('ospiti: titolo karaoke in italiano', (await g.textContent('#g-request-title')).includes('karaoke'), await g.textContent('#g-request-title'));
ok('ospiti: etichetta nome o gruppo', (await g.textContent('#g-name-lbl')) === 'Il tuo nome o gruppo');
ok('ospiti karaoke: solo YouTube, niente Spotify/Amazon/Scrivi', !(await g.isVisible('#src-tabs')) && await g.isVisible('#k-yt'));
await g.fill('#guestName', 'Tavolo 4');
await g.fill('#searchInput', 'Volare');
ok('ospiti: barra di invio in basso sempre visibile con il brano scritto', await g.isVisible('#g-send-main') && (await g.textContent('#send-bar-song')).includes('Volare'));
if (process.env.SHOT) { await g.setViewportSize({ width: 390, height: 844 }); await g.screenshot({ path: process.env.SHOT + '/ospite-barra.png' }); }
await g.click('#g-send-main');
await g.waitForTimeout(400);
const added = await g.evaluate(() => window.__added || []);
ok('ospiti: dal QR karaoke la richiesta ha kind karaoke e sorgente YouTube', added.length === 1 && added[0].kind === 'karaoke' && added[0].source === 'youtube' && added[0].guestName === 'Tavolo 4', JSON.stringify(added));
ok('ospiti: grazie + Seguimi su Instagram', (await g.textContent('#s-title')).startsWith('Grazie') && (await g.getAttribute('#s-ig', 'href')) === 'https://instagram.com/djseanmartins' && await g.isVisible('#s-ig'));
ok('ospiti: nome evento in evidenza', (await g.textContent('#g-event-name')) === 'Festa');
if (process.env.SHOT) { await g.setViewportSize({ width: 390, height: 844 }); await g.screenshot({ path: process.env.SHOT + '/ospite-grazie.png' }); }
await g.goto(base + '/guest.html?e=KAR123');
await g.waitForTimeout(200);
ok('ospiti: senza k=1 testi normali (lingua ricordata)', (await g.textContent('#g-request-title')) === 'Richiedi un brano');
ok('ospiti normali: Spotify/Amazon/YouTube/Scrivi visibili', await g.isVisible('#src-tabs') && !(await g.isVisible('#k-yt')));
if (process.env.SHOT) { await g.setViewportSize({ width: 390, height: 844 }); await g.waitForTimeout(300); await g.screenshot({ path: process.env.SHOT + '/ospite-testata.png', fullPage: true }); }
// Invio direttamente dalla casella di ricerca (testo scritto, Invio)
await g.fill('#searchInput', 'Azzurro Celentano');
await g.press('#searchInput', 'Enter');
await g.waitForTimeout(400);
const added2 = await g.evaluate(() => window.__added || []);
ok('ospiti: invio dalla casella di ricerca con il tasto Invio', added2.length >= 1 && added2.at(-1).title === 'Azzurro Celentano', JSON.stringify(added2.at(-1)));

// ── Telefono ──
if (process.env.SHOT) { const ph = await ctx.newPage(); await ph.setViewportSize({ width: 390, height: 844 }); await ph.addInitScript(() => { window.__seedStore = { 'events/ev1': { djUid: 'dj1', name: 'RADISSON Xmas Party', date: '2026-12-17', code: 'UG6NO0', active: true, createdAt: '2026-12-08T20:00:00Z' } }; }); await ph.goto(base + '/karaoke.html'); await ph.waitForSelector('.req'); await ph.waitForTimeout(300); await ph.screenshot({ path: process.env.SHOT + '/regia-telefono.png', fullPage: true }); await ph.close(); }
{ const ph = await ctx.newPage(); await ph.setViewportSize({ width: 390, height: 844 });
  await ph.addInitScript(() => { window.__seedStore = { 'events/ev1': { djUid: 'dj1', name: 'RADISSON Xmas Party con un nome molto lungo per la prova', date: '2026-12-17', code: 'UG6NO0', active: true, createdAt: '2026-12-08T20:00:00Z' } }; });
  await ph.goto(base + '/karaoke.html'); await ph.waitForSelector('.req');
  const w = await ph.evaluate(() => document.documentElement.scrollWidth);
  ok('regia sul telefono: niente scorrimento orizzontale', w <= 392, 'larghezza ' + w); await ph.close(); }

// ── 4. Link per il PC del karaoke ──
const dj = await ctx.newPage();
await dj.goto(base + '/karaoke.html');
await dj.waitForSelector('.req');
await dj.selectOption('#lk-dur', '12');
await dj.click('#lk-new');
await dj.waitForFunction(() => document.getElementById('lk-url').value.includes('?t='));
const link = await dj.inputValue('#lk-url');
const token = new URL(link).searchParams.get('t');
const sess = await dj.evaluate((t) => window.__store['karaokeSessions/' + t], token);
ok('DJ: crea il link con codice lungo per la serata', token.length >= 20 && sess && sess.eventId === 'ev1' && sess.djUid === 'dj1', link);
ok('DJ: scadenza 12 ore', sess && Math.abs(sess.expiresAt.__ts - Date.now() - 12 * 3600e3) < 60e3);
await dj.waitForFunction(() => document.getElementById('lk-list').textContent.includes('Festa'));
ok('DJ: il link compare tra quelli attivi', true);

const pcPage = await ctx.newPage();
pcPage.on('pageerror', (e) => errors.push('pc ' + e.message));
// il PC ha un archivio suo: gli diamo il link creato dal DJ (in produzione è lo stesso Firestore)
await pcPage.addInitScript((seed) => { window.__seedStore = seed; }, { ['karaokeSessions/' + token]: sess });
await pcPage.goto(base + '/karaoke.html?t=' + token);
await pcPage.waitForSelector('.req', { timeout: 5000 });
ok('PC: si apre senza email e password (accesso anonimo)', await pcPage.evaluate(() => window.__anonSignIn === true) && !(await pcPage.isVisible('#login')));
const dev = await pcPage.evaluate(() => window.__store['karaokeDevices/anonPC']);
ok('PC: si registra sul link', dev && dev.token === new URL(link).searchParams.get('t') && dev.eventId === 'ev1');
ok('PC: mostra la serata e la scadenza, niente scelta serate né pannello link', (await pcPage.textContent('#link-pill')).includes('Festa') && !(await pcPage.isVisible('#ev-sel')) && !(await pcPage.isVisible('#link-panel')));
ok('PC: vede le richieste karaoke', (await pcPage.$$('.req')).length === 3);
await pcPage.click('.req:nth-child(2) .mark');
await pcPage.waitForFunction(() => window.__updates.some((u) => u.rid === 'r1' && u.data.played === true));
ok('PC: segna fatta una richiesta', true);

// Link scaduto e link inesistente
const expired = { ...sess, expiresAt: { __ts: Date.now() - 1000 } };
const pcOld = await ctx.newPage();
await pcOld.addInitScript((seed) => { window.__seedStore = seed; }, { 'karaokeSessions/SCADUTO_abcdefghijklmn': expired });
await pcOld.goto(base + '/karaoke.html?t=SCADUTO_abcdefghijklmn');
await pcOld.waitForFunction(() => !document.getElementById('link-err').classList.contains('hidden'));
ok('PC: link scaduto → messaggio, niente regia', (await pcOld.textContent('#link-err-t')) === 'Link scaduto' && !(await pcOld.isVisible('#app')));
await pcOld.goto(base + '/karaoke.html?t=NONESISTE_abcdefghijklm');
await pcOld.waitForFunction(() => !document.getElementById('link-err').classList.contains('hidden'));
ok('PC: link revocato o inesistente → messaggio', (await pcOld.textContent('#link-err-t')) === 'Link non valido');

// DJ revoca
await dj.click('#lk-list button:nth-of-type(2)');
await dj.waitForFunction((t) => !window.__store['karaokeSessions/' + t], token);
ok('DJ: revoca il link', true);
ok('nessun errore JavaScript (link)', errors.length === 0, errors.join(' | '));
await browser.close();
server.close();

const fail = results.filter((r) => !r.pass);
const lines = results.map((r) => `${r.pass ? '✅' : '❌'} ${r.name}${r.extra && !r.pass ? '  → ' + r.extra : ''}`);
console.log(lines.join('\n'));
console.log(`\n${results.length - fail.length}/${results.length} prove superate`);
process.exit(fail.length ? 1 : 0);
