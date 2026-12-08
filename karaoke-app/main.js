// SpinRequest Karaoke — app per Windows.
// Regia sul monitor principale, schermo karaoke a tutto schermo sul secondo monitor.
// Rispetto al browser: lo schermo va da solo sul 2° monitor, l'audio parte senza clic,
// la pubblicità viene bloccata, c'è la licenza a scadenza e il pulsante ⏻ chiude l'app.
'use strict';
const { app, BrowserWindow, screen, ipcMain, session, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { controlla, MESSAGGI } = require('./licenza');

const SITO = 'https://spinrequest-khaki.vercel.app';
const REGIA = SITO + '/karaoke.html';

// L'audio del video parte senza dover cliccare sullo schermo
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

if (!app.requestSingleInstanceLock()) { app.quit(); }

const DATI = () => app.getPath('userData');
const fileImpostazioni = () => path.join(DATI(), 'impostazioni.json');
function leggiImpostazioni() { try { return JSON.parse(fs.readFileSync(fileImpostazioni(), 'utf8')); } catch (_) { return {}; } }
function salvaImpostazioni(v) { try { fs.mkdirSync(DATI(), { recursive: true }); fs.writeFileSync(fileImpostazioni(), JSON.stringify(v, null, 2)); } catch (_) {} }

let regia = null, schermo = null;

// ── Licenza (codice KAR-…, controllato online; si gestisce dalla pagina Licenze di SpinRequest) ──
async function statoLicenza(codiceNuovo) {
  const imp = leggiImpostazioni();
  const codice = codiceNuovo != null ? codiceNuovo : (imp.licenza || '');
  if (!codice) return { ok: false, motivo: 'vuota', messaggio: '' };
  const r = await controlla(codice, { fetch, cache: imp.licenzaCache || null });
  if (r.ok) {
    imp.licenza = codice;
    if (r.cache) imp.licenzaCache = r.cache;
    salvaImpostazioni(imp);
  }
  return { ...r, messaggio: r.ok ? '' : (MESSAGGI[r.motivo] || 'Licenza non valida.') };
}

// ── Blocco pubblicità (stesse liste di filtri di uBlock: EasyList, EasyPrivacy, …) ──
async function attivaBloccoPubblicita() {
  try {
    const { ElectronBlocker } = require('@ghostery/adblocker-electron');
    const fetch = require('cross-fetch');
    const cache = path.join(DATI(), 'filtri-pubblicita.bin');
    const blocker = await ElectronBlocker.fromPrebuiltAdsAndTracking(fetch, {
      path: cache,
      read: fs.promises.readFile,
      write: fs.promises.writeFile,
    });
    blocker.enableBlockingInSession(session.defaultSession);
    return true;
  } catch (e) {
    console.warn('Blocco pubblicità non attivo:', e && e.message);
    return false;
  }
}

// ── Finestre ──
function monitorSecondario() {
  const principale = screen.getPrimaryDisplay();
  return screen.getAllDisplays().find((d) => d.id !== principale.id) || null;
}

function apriSchermo(url) {
  if (schermo && !schermo.isDestroyed()) { schermo.loadURL(url); schermo.focus(); return schermo; }
  const d = monitorSecondario() || screen.getPrimaryDisplay();
  schermo = new BrowserWindow({
    x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height,
    fullscreen: !!monitorSecondario(), frame: !monitorSecondario(), autoHideMenuBar: true,
    backgroundColor: '#000000', title: 'SpinRequest Karaoke · Schermo',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  schermo.setMenuBarVisibility(false);
  schermo.loadURL(url);
  schermo.on('closed', () => { schermo = null; });
  return schermo;
}

async function apriRegia() {
  const st = await statoLicenza();
  regia = new BrowserWindow({
    width: 1400, height: 900, minWidth: 900, minHeight: 600, autoHideMenuBar: true,
    backgroundColor: '#08080f', title: 'SpinRequest Karaoke · Regia', icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  regia.setMenuBarVisibility(false);
  regia.maximize();

  if (!st.ok) {
    regia.loadFile(path.join(__dirname, 'pagine', 'licenza.html'), { query: { m: st.messaggio || '', c: st.cliente || '' } });
  } else {
    const imp = leggiImpostazioni();
    // Link della serata incollato all'avvio (senza password) oppure accesso del DJ
    regia.loadURL(imp.linkSerata && imp.linkSerata.startsWith(REGIA) ? imp.linkSerata : REGIA);
  }

  // La finestra dello schermo karaoke va sul 2° monitor; gli altri link si aprono nel browser
  regia.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(SITO + '/karaoke-schermo.html')) { apriSchermo(url); return { action: 'deny' }; }
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  regia.webContents.on('will-navigate', (e, url) => {
    // si naviga solo dentro il sito SpinRequest e nelle pagine locali dell'app
    if (!url.startsWith(SITO) && !url.startsWith('file://')) { e.preventDefault(); shell.openExternal(url); }
  });
  regia.on('closed', () => { regia = null; if (schermo && !schermo.isDestroyed()) schermo.close(); app.quit(); });
}

// ── Comandi dalle pagine (preload.js) ──
ipcMain.handle('sr:info', async () => {
  const imp = leggiImpostazioni(); const c = imp.licenzaCache;
  const giorni = c && c.scade ? Math.ceil((new Date(c.scade).getTime() - Date.now()) / 86400e3) : null;
  return { app: true, versione: app.getVersion(), licenza: c ? { cliente: c.cliente, scade: c.scade, giorni } : null, monitor: screen.getAllDisplays().length };
});
ipcMain.handle('sr:salva-licenza', async (_e, codice) => {
  const st = await statoLicenza(String(codice || '').trim());
  if (st.ok && regia) { const imp = leggiImpostazioni(); regia.loadURL(imp.linkSerata && imp.linkSerata.startsWith(REGIA) ? imp.linkSerata : REGIA); }
  return { ok: st.ok, messaggio: st.messaggio, cliente: st.cliente, giorni: st.giorniRimasti };
});
ipcMain.handle('sr:salva-link', (_e, link) => {
  const imp = leggiImpostazioni();
  const l = String(link || '').trim();
  imp.linkSerata = l.startsWith(REGIA) ? l : '';
  salvaImpostazioni(imp);
  if (regia) regia.loadURL(imp.linkSerata || REGIA);
  return { ok: !!imp.linkSerata || !l };
});
ipcMain.handle('sr:esci', () => { app.quit(); });
ipcMain.handle('sr:schermo', (_e, url) => { if (String(url).startsWith(SITO + '/karaoke-schermo.html')) apriSchermo(url); return true; });

app.on('second-instance', () => { if (regia) { if (regia.isMinimized()) regia.restore(); regia.focus(); } });
app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  await attivaBloccoPubblicita();
  apriRegia();
  // se il secondo monitor viene collegato o scollegato, lo schermo si sposta
  screen.on('display-added', () => { if (schermo && !schermo.isDestroyed()) { const d = monitorSecondario(); if (d) { schermo.setBounds(d.bounds); schermo.setFullScreen(true); } } });
});
app.on('window-all-closed', () => app.quit());
