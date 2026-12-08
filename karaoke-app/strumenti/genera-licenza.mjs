// Genera le licenze di SpinRequest Karaoke. Da usare SOLO sul PC di Sean.
//
// Prima volta (crea la coppia di chiavi):
//   npm run licenza -- --init
//   → chiave PRIVATA in Documenti\claude\licenze-karaoke-PRIVATO\chiave-privata.pem (non condividerla mai)
//   → chiave PUBBLICA in karaoke-app\licenza-pubblica.pem (entra nell'installer)
//
// Nuova licenza:
//   npm run licenza -- --cliente "Radisson Blu" --giorni 30
//   npm run licenza -- --cliente "Mario Rossi DJ" --fino 2027-06-30
// Stampa il codice da incollare nell'app (e lo salva in licenze-karaoke-PRIVATO\emesse.csv).
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const APP = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PRIVATO = process.env.SR_LICENZE_DIR || path.join(os.homedir(), 'Documents', 'claude', 'licenze-karaoke-PRIVATO');
const FILE_PRIV = path.join(PRIVATO, 'chiave-privata.pem');
const FILE_PUB = path.join(APP, 'licenza-pubblica.pem');

const args = process.argv.slice(2);
const arg = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };
const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

if (args.includes('--init')) {
  if (fs.existsSync(FILE_PRIV)) { console.error('Esiste già una chiave privata in ' + FILE_PRIV + ': non la sovrascrivo.'); process.exit(1); }
  fs.mkdirSync(PRIVATO, { recursive: true });
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  fs.writeFileSync(FILE_PRIV, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  fs.writeFileSync(FILE_PUB, publicKey.export({ type: 'spki', format: 'pem' }));
  console.log('Chiave privata: ' + FILE_PRIV + '  (tienila al sicuro, non va mai condivisa né messa su GitHub)');
  console.log('Chiave pubblica: ' + FILE_PUB + '  (entra nell\'app)');
  process.exit(0);
}

// Rigenera la chiave pubblica dalla privata (se licenza-pubblica.pem è andata persa)
if (args.includes('--pubblica')) {
  if (!fs.existsSync(FILE_PRIV)) { console.error('Manca la chiave privata in ' + FILE_PRIV); process.exit(1); }
  fs.writeFileSync(FILE_PUB, crypto.createPublicKey(fs.readFileSync(FILE_PRIV, 'utf8')).export({ type: 'spki', format: 'pem' }));
  console.log('Chiave pubblica rigenerata: ' + FILE_PUB);
  process.exit(0);
}

const cliente = (arg('cliente') || '').trim();
if (!cliente) { console.error('Indica il cliente: --cliente "Nome"'); process.exit(1); }
if (!fs.existsSync(FILE_PRIV)) { console.error('Manca la chiave privata: esegui prima  npm run licenza -- --init'); process.exit(1); }
let scade;
if (arg('fino')) scade = new Date(arg('fino') + 'T23:59:59');
else scade = new Date(Date.now() + Number(arg('giorni') || 30) * 86400e3);
if (isNaN(scade.getTime())) { console.error('Data non valida'); process.exit(1); }

const dati = { p: 'spinrequest-karaoke', c: cliente.slice(0, 80), i: new Date().toISOString(), e: scade.toISOString(), id: crypto.randomBytes(6).toString('hex') };
const parteDati = b64url(JSON.stringify(dati));
const firma = crypto.sign(null, Buffer.from(parteDati, 'utf8'), crypto.createPrivateKey(fs.readFileSync(FILE_PRIV, 'utf8')));
const codice = parteDati + '.' + b64url(firma);

fs.appendFileSync(path.join(PRIVATO, 'emesse.csv'), `${dati.i};${dati.id};${JSON.stringify(dati.c)};${dati.e}\n`);
console.log('\nLicenza per ' + dati.c + ', valida fino al ' + scade.toLocaleString('it-IT') + ':\n');
console.log(codice + '\n');
