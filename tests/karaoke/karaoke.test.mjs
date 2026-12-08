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
  const db = window.__db = { events: {
    ev1: { djUid: 'dj1', name: 'Festa', code: 'KAR123', active: true, createdAt: '2026-12-08T20:00:00Z',
      requests: {
        r1: { kind: 'karaoke', title: 'Hello', artist: 'Adele', guestName: 'Giulia', played: false, createdAt: '2026-12-08T21:00:00Z' },
        r2: { kind: 'karaoke', title: 'Wonderwall', artist: 'Oasis', guestName: 'Gruppo Ufficio', played: false, createdAt: '2026-12-08T21:01:00Z', ytId: 'SAVEDWONDER' },
        rDJ: { title: 'Levitating', artist: 'Dua Lipa', guestName: 'Marco', played: false, createdAt: '2026-12-08T20:45:00Z' },
        r3: { kind: 'karaoke', title: 'Bohemian Rhapsody', artist: 'Queen', guestName: '', played: true, createdAt: '2026-12-08T20:30:00Z' },
      } } } };
  window.__updates = [];
  const listeners = [];
  function reqSnap(evId){ const rq = db.events[evId].requests; return { docs: Object.keys(rq).map((id)=>({ id, data:()=>({...rq[id]}) })) }; }
  function notify(){ listeners.forEach((l)=>l.cb(reqSnap(l.ev))); }
  window.firebase = {
    initializeApp(){},
    auth(){ return { onAuthStateChanged(cb){ setTimeout(()=>cb({ uid:'dj1' }),0); }, signInWithEmailAndPassword: async()=>{} }; },
    firestore(){ return { collection(name){ return {
      where(){ const q = { limit(){ return q; }, where(){ return q; }, get: async()=>({ empty:false, docs: Object.keys(db.events).map((id)=>({ id, data:()=>{ const {requests, ...e} = db.events[id]; return e; } })) }) }; return q; },
      doc(evId){ if (name === 'djs') return { get: async()=>({ data:()=>({ djName:'DjSeanMartins', instagram:'https://www.instagram.com/djseanmartins/' }) }) };
        return { onSnapshot(cb){ const { requests, ...e } = db.events[evId] || {}; setTimeout(()=>cb({ exists:true, id:evId, data:()=>e }),0); return ()=>{}; }, collection(){ return {
        add: async(data)=>{ const id='g'+Date.now(); db.events[evId].requests[id]=data; window.__added=(window.__added||[]).concat([data]); setTimeout(notify,0); return { id }; },
        onSnapshot(cb){ const l={ev:evId,cb}; listeners.push(l); setTimeout(()=>cb(reqSnap(evId)),0); return ()=>{}; },
        doc(rid){ return { update: async(data)=>{ window.__updates.push({rid,data}); Object.assign(db.events[evId].requests[rid], data); setTimeout(notify,0); } }; },
      }; } }; },
    }; } }; },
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
ok('schermo: prossimo diventa Gruppo Ufficio', (await screen.textContent('#next-who')) === 'Gruppo Ufficio');

// Lingua e posizione QR
await regia.selectOption('#c-lang', 'de');
await regia.selectOption('#c-pos', 'tl');
await screen.waitForFunction(() => document.getElementById('qr-box').className === 'tl');
ok('schermo: testo QR in tedesco', (await screen.textContent('#cap-small')) === 'Scannen und Song wünschen');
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

// Spegnimento
await regia.click('#power');
ok('regia: spento', await regia.$eval('#offscreen', (e) => !e.classList.contains('hidden')));
await regia.waitForTimeout(300);
ok('schermo: chiuso o spento', screen.isClosed() || await screen.$eval('#off', (e) => e.classList.contains('on')));

ok('nessun errore JavaScript', errors.length === 0, errors.join(' | '));

// ── 3. Pagina ospiti in modalità karaoke ──
const g = await ctx.newPage();
await g.goto(base + '/guest.html?e=KAR123&k=1&lang=it');
await g.waitForTimeout(300);
ok('ospiti: titolo karaoke in italiano', (await g.textContent('#g-request-title')).includes('karaoke'), await g.textContent('#g-request-title'));
ok('ospiti: etichetta nome o gruppo', (await g.textContent('#g-name-lbl')) === 'Il tuo nome o gruppo');
ok('ospiti karaoke: solo YouTube, niente Spotify/Amazon/Scrivi', !(await g.isVisible('#src-tabs')) && await g.isVisible('#k-yt'));
await g.fill('#guestName', 'Tavolo 4');
await g.fill('#searchInput', 'Volare');
await g.click('#g-send-btn');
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

await browser.close();
server.close();

const fail = results.filter((r) => !r.pass);
const lines = results.map((r) => `${r.pass ? '✅' : '❌'} ${r.name}${r.extra && !r.pass ? '  → ' + r.extra : ''}`);
console.log(lines.join('\n'));
console.log(`\n${results.length - fail.length}/${results.length} prove superate`);
process.exit(fail.length ? 1 : 0);
