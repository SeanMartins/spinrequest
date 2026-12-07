/* Componenti condivisi in JS puro: icone, toast, dialog di conferma, i18n, utilità.
 * Porting di mostra-vocale src/ui/ (Button, ConfirmDialog, EmptyState, Toast).
 * Richiede assets/icons.js (window.LUCIDE). */
(function () {
  'use strict';

  // ── Sicurezza ───────────────────────────────────────────
  // Ogni testo che arriva da Firestore o dall'utente passa da qui prima di innerHTML.
  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Accetta solo URL con schemi noti: blocca javascript:, data:, ecc.
  function safeUrl(url, schemes) {
    if (!url) return '';
    const allowed = schemes || ['https:', 'http:'];
    try {
      const u = new URL(String(url).trim(), location.href);
      return allowed.includes(u.protocol) ? u.href : '';
    } catch (e) {
      return '';
    }
  }

  // ── Icone ───────────────────────────────────────────────
  function icon(name, size, extraClass) {
    const s = size || 16;
    const body = (window.LUCIDE && window.LUCIDE[name]) || '';
    return `<svg class="icon ${extraClass || ''}" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;
  }

  // Sostituisce <i data-icon="nome" data-size="20"></i> con l'SVG corrispondente.
  function hydrateIcons(root) {
    (root || document).querySelectorAll('i[data-icon]').forEach((el) => {
      el.outerHTML = icon(el.dataset.icon, Number(el.dataset.size) || 16, el.className);
    });
  }

  // ── i18n ────────────────────────────────────────────────
  let dict = {};
  let fallback = {};
  let currentLang = 'en';

  function setDictionaries(all, lang) {
    currentLang = all[lang] ? lang : 'en';
    dict = all[currentLang];
    fallback = all.en;
    document.documentElement.lang = currentLang;
  }

  function t(key, vars) {
    let s = dict[key] != null ? dict[key] : fallback[key] != null ? fallback[key] : key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
    return s;
  }

  // data-i18n → textContent, data-i18n-ph → placeholder, data-i18n-aria → aria-label (+ title)
  function applyI18n(root) {
    const r = root || document;
    r.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    r.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
    r.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      const v = t(el.dataset.i18nAria);
      el.setAttribute('aria-label', v);
      el.title = v;
    });
  }

  // ── Toast ───────────────────────────────────────────────
  const TOAST_ICONS = { success: 'circle-check', error: 'circle-alert', info: 'info' };
  let region = null;

  function ensureRegion() {
    if (region) return region;
    region = document.createElement('div');
    region.className = 'toast-region';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    document.body.appendChild(region);
    return region;
  }

  // toast(msg, { tone: 'info'|'success'|'error', duration, action: { label, onClick } })
  function toast(message, opts) {
    const o = opts || {};
    const tone = o.tone || 'info';
    const el = document.createElement('div');
    el.className = `toast toast-${tone}`;
    el.innerHTML = `${icon(TOAST_ICONS[tone] || 'info', 16)}<span class="toast-message">${esc(message)}</span>` +
      (o.action ? `<button type="button" class="toast-action">${esc(o.action.label)}</button>` : '') +
      `<button type="button" class="toast-close" aria-label="${esc(t('close'))}">${icon('x', 14)}</button>`;
    let timer = null;
    const dismiss = () => { clearTimeout(timer); el.remove(); };
    el.querySelector('.toast-close').addEventListener('click', () => { dismiss(); if (o.onDismiss) o.onDismiss(); });
    if (o.action) {
      el.querySelector('.toast-action').addEventListener('click', () => { dismiss(); o.action.onClick(); });
    }
    ensureRegion().appendChild(el);
    const duration = o.duration === 0 ? 0 : o.duration || 4000;
    if (duration) timer = setTimeout(() => { el.remove(); if (o.onDismiss) o.onDismiss(); }, duration);
    return dismiss;
  }

  // ── Dialog di conferma (al posto di window.confirm) ─────
  // Ritorna una Promise<boolean>. Usa <dialog> nativo: focus trap ed Esc gestiti dal browser.
  function confirmDialog(opts) {
    const o = opts || {};
    return new Promise((resolve) => {
      const d = document.createElement('dialog');
      d.className = 'dialog';
      d.setAttribute('aria-labelledby', 'cd-title');
      if (o.description) d.setAttribute('aria-describedby', 'cd-desc');
      const tone = o.tone || 'danger';
      d.innerHTML = `<div class="dialog-panel">
        <h2 id="cd-title" class="dialog-title">${esc(o.title)}</h2>
        ${o.description ? `<p id="cd-desc" class="dialog-desc">${esc(o.description)}</p>` : ''}
        <div class="dialog-actions">
          <button type="button" class="btn btn-ghost" data-act="cancel">${esc(o.cancelLabel || t('cancel'))}</button>
          <button type="button" class="btn ${tone === 'danger' ? 'btn-danger' : 'btn-accent'}" data-act="ok">${esc(o.confirmLabel || t('confirm'))}</button>
        </div></div>`;
      const done = (v) => { d.close(); d.remove(); resolve(v); };
      d.addEventListener('cancel', (e) => { e.preventDefault(); done(false); });
      d.addEventListener('click', (e) => {
        if (e.target === d) return done(false);
        const act = e.target.closest('[data-act]');
        if (act) done(act.dataset.act === 'ok');
      });
      document.body.appendChild(d);
      d.showModal();
      d.querySelector('[data-act="cancel"]').focus();
    });
  }

  // Apre/chiude un <dialog> già presente nella pagina, chiudendolo anche col click sul backdrop.
  function openDialog(el) {
    if (!el.dataset.wired) {
      el.dataset.wired = '1';
      el.addEventListener('click', (e) => { if (e.target === el && !el.dataset.busy) el.close(); });
    }
    if (!el.open) el.showModal();
  }

  // ── Stato vuoto ─────────────────────────────────────────
  function emptyState(o) {
    return `<div class="empty ${o.small ? 'empty-sm' : ''}">
      ${o.icon ? `<div class="empty-icon">${icon(o.icon, 20)}</div>` : ''}
      <p class="empty-title">${esc(o.title)}</p>
      ${o.body ? `<p class="empty-body">${esc(o.body)}</p>` : ''}
      ${o.action ? `<div class="empty-action">${o.action}</div>` : ''}
    </div>`;
  }

  // ── Pulsante con stato di caricamento ───────────────────
  function setBusy(btn, busy, label) {
    if (!btn) return;
    if (busy) {
      if (!btn.dataset.html) btn.dataset.html = btn.innerHTML;
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      btn.innerHTML = icon('loader-circle', 16, 'spinner') + (label ? `<span>${esc(label)}</span>` : '');
    } else {
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      if (btn.dataset.html) { btn.innerHTML = btn.dataset.html; delete btn.dataset.html; }
    }
  }

  // ── Varie ───────────────────────────────────────────────
  function initials(name) {
    return String(name || 'DJ').trim().split(/\s+/).map((w) => w[0] || '').join('').slice(0, 2).toUpperCase() || 'DJ';
  }

  function avatarHtml(name, photo) {
    const src = safeUrl(photo, ['https:']);
    return src
      ? `<img src="${esc(src)}" alt="" onerror="this.replaceWith(document.createTextNode('${esc(initials(name))}'))">`
      : esc(initials(name));
  }

  function artHtml(thumb, size) {
    const src = safeUrl(thumb, ['https:']);
    return src ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()">` : icon('music', size || 20);
  }

  // Chiave per riconoscere lo stesso brano scritto in modi diversi.
  function songKey(title, artist) {
    const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/\(.*?\)|\[.*?\]/g, '').replace(/feat\..*$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
    return norm(title) + '|' + norm(artist);
  }

  function money(n) {
    const v = Number(n) || 0;
    return '€' + (v % 1 ? v.toFixed(2) : String(v));
  }

  function timeAgo(iso) {
    if (!iso) return '';
    const diff = (Date.now() - new Date(iso).getTime()) / 1000;
    const rtf = new Intl.RelativeTimeFormat(currentLang, { numeric: 'auto', style: 'short' });
    if (diff < 45) return rtf.format(0, 'second');
    if (diff < 3600) return rtf.format(-Math.round(diff / 60), 'minute');
    if (diff < 86400) return rtf.format(-Math.round(diff / 3600), 'hour');
    return rtf.format(-Math.round(diff / 86400), 'day');
  }

  // QR generato in locale (assets/vendor/qrcode-generator-1.4.4.js), niente servizi esterni.
  function qrSvg(text) {
    if (typeof window.qrcode !== 'function') return '';
    const qr = window.qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    const m = 2; // margine in moduli
    let d = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
    }
    const size = n + m * 2;
    return `<svg viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#151412"/></svg>`;
  }

  function downloadFile(name, content, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function csvCell(v) {
    const s = String(v == null ? '' : v);
    // Neutralizza formule (=, +, -, @) all'apertura in Excel
    const safe = /^[=+\-@]/.test(s) ? "'" + s : s;
    return '"' + safe.replace(/"/g, '""') + '"';
  }

  // Tema: dark | light | auto (salvato per dispositivo)
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme || 'dark';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim() || '#151412';
  }

  function storageGet(k, fb) { try { const v = localStorage.getItem(k); return v == null ? fb : v; } catch (e) { return fb; } }
  function storageSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage non disponibile */ } }

  // ── Finestra delle richieste di un evento ───────────────
  // Un evento accetta richieste fino alle 06:00 del giorno dopo la sua data (ora locale),
  // così le serate che passano la mezzanotte restano aperte. "closesAt" (Timestamp
  // Firestore) è la scadenza salvata: la scrive il DJ alla creazione o all'avvio, e le
  // regole Firestore la usano per rifiutare le richieste in ritardo.
  const CLOSE_HOUR = 6;
  function toDate(v) {
    if (!v) return null;
    if (typeof v.toDate === 'function') return v.toDate();
    if (typeof v.seconds === 'number') return new Date(v.seconds * 1000);
    const d = new Date(v);
    return isNaN(d) ? null : d;
  }
  // Scadenza calcolata dalla data dell'evento (stringa AAAA-MM-GG).
  function closesAtForDate(dateStr) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr || '');
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1, CLOSE_HOUR, 0, 0, 0);
  }
  // Scadenza per un evento avviato a mano adesso: la più lontana tra quella della sua
  // data e le prossime 06:00 che distano almeno 2 ore (un evento vecchio riavviato
  // resta aperto per la serata in corso).
  function closesAtForStart(dateStr, now) {
    const n = now || new Date();
    const next = new Date(n.getFullYear(), n.getMonth(), n.getDate(), CLOSE_HOUR, 0, 0, 0);
    while (next.getTime() - n.getTime() < 2 * 3600 * 1000) next.setDate(next.getDate() + 1);
    const byDate = closesAtForDate(dateStr);
    return byDate && byDate > next ? byDate : next;
  }
  function eventClosesAt(ev) {
    if (!ev) return null;
    return toDate(ev.closesAt) || closesAtForDate(ev.date);
  }
  function eventExpired(ev, now) {
    const c = eventClosesAt(ev);
    return !!c && (now || new Date()).getTime() >= c.getTime();
  }

  window.UI = {
    esc, safeUrl, icon, hydrateIcons, setDictionaries, t, applyI18n, toast, confirm: confirmDialog, openDialog,
    emptyState, setBusy, initials, avatarHtml, artHtml, songKey, money, timeAgo, qrSvg, downloadFile, csvCell,
    applyTheme, storageGet, storageSet,
    closesAtForDate, closesAtForStart, eventClosesAt, eventExpired,
    get lang() { return currentLang; },
  };
})();
