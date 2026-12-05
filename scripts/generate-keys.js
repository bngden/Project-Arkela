#!/usr/bin/env node
'use strict';

/**
 * Membuat pasangan kunci RSA untuk JWT (pengembangan lokal).
 * Hasil: infra/keys/jwt-private.pem & jwt-public.pem (diabaikan git).
 * Produksi: kunci dibuat & disimpan di secret store, BUKAN di repo.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const dir = path.join(__dirname, '..', 'infra', 'keys');
const priv = path.join(dir, 'jwt-private.pem');
if (fs.existsSync(priv) && !process.argv.includes('--force')) {
  console.log(`Kunci sudah ada di ${priv} (pakai --force untuk membuat ulang).`);
  process.exit(0);
}
fs.mkdirSync(dir, { recursive: true });
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
fs.writeFileSync(priv, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
fs.writeFileSync(path.join(dir, 'jwt-public.pem'), publicKey.export({ type: 'spki', format: 'pem' }));
console.log(`Kunci JWT dibuat di ${dir}`);
