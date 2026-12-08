// Prova automatica della licenza online (Firebase simulato).
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { controlla, normalizza } = require('../licenza.js');
const tra = (g) => new Date(Date.now() + g * 86400e3).toISOString();
const doc = (f) => ({ fields: f });
function finto(db) {
  return async (url) => {
    if (db === 'offline') throw new Error('offline');
    const cod = decodeURIComponent(url.split('/karaokeLicenses/')[1].split('?')[0]);
    const d = db[cod];
    if (!d) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => d };
  };
}
const DB = {
  'KAR-AAAA-BBBB-CCCC': doc({ client: { stringValue: 'Radisson Blu' }, expiresAt: { timestampValue: tra(30) }, active: { booleanValue: true } }),
  'KAR-SCAD-UTAA-AAAA': doc({ client: { stringValue: 'Vecchio' }, expiresAt: { timestampValue: tra(-1) }, active: { booleanValue: true } }),
  'KAR-OFFF-OFFF-OFFF': doc({ client: { stringValue: 'Bloccato' }, expiresAt: { timestampValue: tra(30) }, active: { booleanValue: false } }),
};
const okCache = { codice: 'KAR-AAAA-BBBB-CCCC', ok: true, cliente: 'Radisson Blu', scade: tra(30), controllatoIl: new Date(Date.now() - 86400e3).toISOString() };
const casi = [
  ['codice valido (anche scritto minuscolo e senza trattini)', await controlla('kar aaaabbbbcccc', { fetch: finto(DB) }), (r) => r.ok && r.cliente === 'Radisson Blu' && r.giorniRimasti === 30 && r.cache],
  ['codice inesistente', await controlla('KAR-ZZZZ-ZZZZ-ZZZZ', { fetch: finto(DB) }), (r) => !r.ok && r.motivo === 'inesistente'],
  ['licenza scaduta', await controlla('KAR-SCAD-UTAA-AAAA', { fetch: finto(DB) }), (r) => !r.ok && r.motivo === 'scaduta'],
  ['licenza disattivata da Sean', await controlla('KAR-OFFF-OFFF-OFFF', { fetch: finto(DB) }), (r) => !r.ok && r.motivo === 'disattivata'],
  ['codice scritto male', await controlla('ciao', { fetch: finto(DB) }), (r) => !r.ok && r.motivo === 'formato'],
  ['senza Internet, controllo riuscito ieri: funziona', await controlla('KAR-AAAA-BBBB-CCCC', { fetch: finto('offline'), cache: okCache }), (r) => r.ok && r.offline],
  ['senza Internet da più di 3 giorni: chiede Internet', await controlla('KAR-AAAA-BBBB-CCCC', { fetch: finto('offline'), cache: { ...okCache, controllatoIl: new Date(Date.now() - 4 * 86400e3).toISOString() } }), (r) => !r.ok && r.motivo === 'rete'],
  ['senza Internet e mai controllata: chiede Internet', await controlla('KAR-AAAA-BBBB-CCCC', { fetch: finto('offline') }), (r) => !r.ok && r.motivo === 'rete'],
  ['orologio del PC portato indietro', await controlla('KAR-AAAA-BBBB-CCCC', { fetch: finto(DB), cache: { ...okCache, controllatoIl: tra(3) } }), (r) => !r.ok && r.motivo === 'orologio'],
  ['formato del codice', normalizza('kar7f3k92qxm4tb'), (r) => r === 'KAR-7F3K-92QX-M4TB'],
];
let ko = 0;
for (const [nome, r, atteso] of casi) { const pass = atteso(r); if (!pass) ko++; console.log((pass ? '✅ ' : '❌ ') + nome + (pass ? '' : '  → ' + JSON.stringify(r))); }
console.log(`\n${casi.length - ko}/${casi.length} prove superate`);
process.exit(ko ? 1 : 0);
