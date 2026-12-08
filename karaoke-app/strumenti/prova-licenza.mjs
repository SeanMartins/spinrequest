// Prova automatica della licenza (senza Electron): firma vera Ed25519 con chiavi di prova.
import crypto from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { verifica } = require('../licenza.js');
const b64url = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const pub = publicKey.export({ type: 'spki', format: 'pem' });
const altra = crypto.generateKeyPairSync('ed25519').privateKey;
function crea(dati, chiave = privateKey) { const p = b64url(JSON.stringify(dati)); return p + '.' + b64url(crypto.sign(null, Buffer.from(p), chiave)); }
const base = { p: 'spinrequest-karaoke', c: 'Radisson Blu', i: new Date().toISOString(), id: 'abc' };
const tra = (g) => new Date(Date.now() + g * 86400e3).toISOString();
const casi = [
  ['licenza valida 30 giorni', verifica(crea({ ...base, e: tra(30) }), pub), (r) => r.ok && r.giorniRimasti === 30 && r.dati.c === 'Radisson Blu'],
  ['licenza scaduta', verifica(crea({ ...base, e: tra(-1) }), pub), (r) => !r.ok && r.motivo === 'scaduta'],
  ['firmata con un\'altra chiave', verifica(crea({ ...base, e: tra(30) }, altra), pub), (r) => !r.ok && r.motivo === 'firma'],
  ['dati modificati (scadenza allungata)', (() => { const l = crea({ ...base, e: tra(1) }); const [, f] = l.split('.'); return verifica(b64url(JSON.stringify({ ...base, e: tra(999) })) + '.' + f, pub); })(), (r) => !r.ok && r.motivo === 'firma'],
  ['prodotto diverso', verifica(crea({ ...base, p: 'poster-session', e: tra(30) }), pub), (r) => !r.ok && r.motivo === 'prodotto'],
  ['codice incompleto', verifica('abc', pub), (r) => !r.ok && r.motivo === 'formato'],
  ['spazi e a capo incollati', verifica(crea({ ...base, e: tra(5) }).replace(/(.{20})/g, '$1\n '), pub), (r) => r.ok],
  ['orologio del PC portato indietro', verifica(crea({ ...base, e: tra(30) }), pub, new Date(), new Date(Date.now() + 3 * 86400e3).toISOString()), (r) => !r.ok && r.motivo === 'orologio'],
  ['app senza chiave pubblica', verifica(crea({ ...base, e: tra(30) }), ''), (r) => !r.ok && r.motivo === 'chiave'],
];
let ko = 0;
for (const [nome, r, atteso] of casi) { const pass = atteso(r); if (!pass) ko++; console.log((pass ? '✅ ' : '❌ ') + nome + (pass ? '' : '  → ' + JSON.stringify(r))); }
console.log(`\n${casi.length - ko}/${casi.length} prove superate`);
process.exit(ko ? 1 : 0);
