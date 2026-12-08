// Licenza di SpinRequest Karaoke: un codice corto (es. KAR-7F3K-92QX-M4TB) creato da Sean nella pagina
// "Licenze" di SpinRequest. L'app lo controlla online su Firebase (karaokeLicenses/{codice}):
// Sean può allungarlo, disattivarlo o eliminarlo in qualunque momento dal telefono.
// Senza Internet l'app continua a funzionare per 3 giorni dall'ultimo controllo riuscito (mai oltre la scadenza).
'use strict';

const PROGETTO = 'spinrequest-c0aa1';
const API_KEY = 'AIzaSyC2pfiikTAuxdwux63ZG_HnfEwrnj6auJw';   // chiave web pubblica di Firebase (la stessa del sito)
const GRAZIA_OFFLINE_MS = 3 * 86400e3;

function normalizza(codice) {
  const c = String(codice || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const corpo = c.startsWith('KAR') ? c.slice(3) : c;
  if (corpo.length !== 12) return '';
  return 'KAR-' + corpo.slice(0, 4) + '-' + corpo.slice(4, 8) + '-' + corpo.slice(8, 12);
}

function campi(doc) {
  const f = (doc && doc.fields) || {};
  return {
    cliente: f.client && f.client.stringValue || '',
    scade: f.expiresAt && f.expiresAt.timestampValue ? new Date(f.expiresAt.timestampValue) : null,
    attiva: !(f.active && f.active.booleanValue === false),
  };
}

/**
 * Controlla il codice.
 * @param {string} codice
 * @param {{ fetch: Function, adesso?: Date, cache?: object }} opz cache = ultimo controllo riuscito salvato dall'app
 * @returns {Promise<{ ok, motivo?, cliente?, scade?, giorniRimasti?, offline?, cache? }>}
 */
async function controlla(codice, opz) {
  const adesso = opz.adesso || new Date();
  const cod = normalizza(codice);
  if (!cod) return { ok: false, motivo: 'formato' };
  const cache = opz.cache && opz.cache.codice === cod ? opz.cache : null;
  // Orologio del PC portato indietro per allungare la licenza
  if (cache && adesso.getTime() < new Date(cache.controllatoIl).getTime() - 3600e3) return { ok: false, motivo: 'orologio' };
  let risposta;
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${PROGETTO}/databases/(default)/documents/karaokeLicenses/${encodeURIComponent(cod)}?key=${API_KEY}`;
    risposta = await opz.fetch(url);
  } catch (_) { risposta = null; }

  if (!risposta || (risposta.status >= 500) || risposta.status === 0) {
    // Niente Internet: vale l'ultimo controllo riuscito, per 3 giorni e mai oltre la scadenza
    if (cache && cache.ok && adesso.getTime() - new Date(cache.controllatoIl).getTime() < GRAZIA_OFFLINE_MS && adesso < new Date(cache.scade)) {
      return { ok: true, offline: true, cliente: cache.cliente, scade: new Date(cache.scade), giorniRimasti: giorni(new Date(cache.scade), adesso) };
    }
    return { ok: false, motivo: 'rete' };
  }
  if (risposta.status === 404) return { ok: false, motivo: 'inesistente' };
  if (!risposta.ok) return { ok: false, motivo: 'rete' };
  const d = campi(await risposta.json());
  if (!d.attiva) return { ok: false, motivo: 'disattivata', cliente: d.cliente };
  if (!d.scade || adesso >= d.scade) return { ok: false, motivo: 'scaduta', cliente: d.cliente };
  return {
    ok: true, cliente: d.cliente, scade: d.scade, giorniRimasti: giorni(d.scade, adesso),
    cache: { codice: cod, ok: true, cliente: d.cliente, scade: d.scade.toISOString(), controllatoIl: adesso.toISOString() },
  };
}
function giorni(scade, adesso) { return Math.ceil((scade.getTime() - adesso.getTime()) / 86400e3); }

const MESSAGGI = {
  formato: 'Il codice deve essere come KAR-XXXX-XXXX-XXXX: controllalo e riprova.',
  inesistente: 'Questo codice non esiste. Controlla di averlo scritto bene.',
  disattivata: 'Questa licenza è stata disattivata. Contatta DjSeanMartins.',
  scaduta: 'La licenza è scaduta. Contatta DjSeanMartins per rinnovarla.',
  orologio: 'La data del PC è indietro: correggi data e ora di Windows.',
  rete: 'Serve Internet per controllare la licenza la prima volta (e almeno ogni 3 giorni).',
};

module.exports = { controlla, normalizza, MESSAGGI };
