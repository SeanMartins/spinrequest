// Licenza a scadenza di SpinRequest Karaoke (stesso principio della Poster Session).
// Formato: <dati in base64url>.<firma Ed25519 in base64url>
//   dati = { p: "spinrequest-karaoke", c: "cliente", i: "emessa ISO", e: "scade ISO", id: "codice" }
// La firma si crea solo con la chiave PRIVATA, che resta sul PC di Sean (strumenti/genera-licenza.mjs).
// L'app contiene solo la chiave PUBBLICA (licenza-pubblica.pem): può verificare, non può creare licenze.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PRODOTTO = 'spinrequest-karaoke';

function b64urlDecode(s) {
  s = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return Buffer.from(s, 'base64');
}

function leggiChiavePubblica(dir) {
  const f = path.join(dir, 'licenza-pubblica.pem');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
}

/**
 * Verifica una licenza.
 * @returns {{ ok: boolean, motivo?: string, dati?: object, giorniRimasti?: number }}
 */
function verifica(testo, chiavePubblicaPem, adesso = new Date(), ultimoAvvio = null) {
  if (!chiavePubblicaPem) return { ok: false, motivo: 'chiave' };
  const t = String(testo || '').trim().replace(/\s+/g, '');
  const [parteDati, parteFirma] = t.split('.');
  if (!parteDati || !parteFirma) return { ok: false, motivo: 'formato' };
  let valida = false;
  try {
    valida = crypto.verify(null, Buffer.from(parteDati, 'utf8'), crypto.createPublicKey(chiavePubblicaPem), b64urlDecode(parteFirma));
  } catch (_) { valida = false; }
  if (!valida) return { ok: false, motivo: 'firma' };
  let dati;
  try { dati = JSON.parse(b64urlDecode(parteDati).toString('utf8')); } catch (_) { return { ok: false, motivo: 'formato' }; }
  if (dati.p !== PRODOTTO) return { ok: false, motivo: 'prodotto', dati };
  const scade = new Date(dati.e);
  if (isNaN(scade.getTime())) return { ok: false, motivo: 'formato', dati };
  // Orologio portato indietro per allungare la licenza: oltre 1 ora prima dell'ultimo avvio
  if (ultimoAvvio && adesso.getTime() < new Date(ultimoAvvio).getTime() - 3600e3) return { ok: false, motivo: 'orologio', dati };
  if (adesso.getTime() >= scade.getTime()) return { ok: false, motivo: 'scaduta', dati };
  const giorniRimasti = Math.ceil((scade.getTime() - adesso.getTime()) / 86400e3);
  return { ok: true, dati, giorniRimasti };
}

const MESSAGGI = {
  chiave: 'Questa copia dell\'app non contiene la chiave di verifica delle licenze.',
  formato: 'Il codice di licenza non è scritto correttamente: copialo di nuovo per intero.',
  firma: 'Il codice di licenza non è valido.',
  prodotto: 'Questo codice è per un altro prodotto, non per SpinRequest Karaoke.',
  scaduta: 'La licenza è scaduta.',
  orologio: 'La data del PC è indietro rispetto all\'ultimo avvio: correggi data e ora di Windows.',
};

module.exports = { verifica, leggiChiavePubblica, MESSAGGI, PRODOTTO };
