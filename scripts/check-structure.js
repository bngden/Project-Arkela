#!/usr/bin/env node
'use strict';

/**
 * PENJAGA KONSISTENSI — dijalankan di CI dan sebelum membuat Pull Request:  npm run check
 * Menolak pola yang membuat service saling bentrok atau membuat ulang fondasi.
 * Tidak membutuhkan dependensi selain @arkela/contracts.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { SERVICES, SERVICE_KEYS, SUBSCRIPTIONS, EVENTS } = require('../packages/contracts/src');

const ROOT = path.join(__dirname, '..');
const problems = [];
const fail = (msg) => problems.push(msg);
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(ROOT, p));

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

// 1. Folder service sesuai registry (tepat 9 service inti)
const folders = fs.readdirSync(path.join(ROOT, 'services')).filter((f) => fs.statSync(path.join(ROOT, 'services', f)).isDirectory());
const expected = SERVICE_KEYS.map((k) => SERVICES[k].folder);
for (const f of folders) if (!expected.includes(f)) fail(`services/${f} tidak terdaftar di registry @arkela/contracts (hanya 9 service inti yang diizinkan).`);
for (const f of expected) if (!folders.includes(f)) fail(`services/${f} hilang.`);

const REQUIRED = ['package.json', 'README.md', 'CLAUDE.md', 'src/index.js', 'src/routes.js', 'src/events/handlers.js', 'src/jobs.js', 'migrations/001_base.sql', 'migrations/002_schema.sql'];
const baseHashes = new Set();
const eventValues = new Set(Object.values(EVENTS));
const otherPorts = (key) => SERVICE_KEYS.filter((k) => k !== key).map((k) => SERVICES[k].port);

for (const key of SERVICE_KEYS) {
  const svc = SERVICES[key];
  const dir = `services/${svc.folder}`;
  for (const r of REQUIRED) if (!exists(`${dir}/${r}`)) fail(`${dir}/${r} wajib ada.`);
  if (!exists(`${dir}/package.json`)) continue;

  // 2. Nama paket sesuai registry
  const pkg = JSON.parse(read(`${dir}/package.json`));
  if (pkg.name !== svc.packageName) fail(`${dir}/package.json: name harus "${svc.packageName}".`);

  // 3. Migrasi 001_base.sql identik di semua service
  baseHashes.add(crypto.createHash('sha256').update(read(`${dir}/migrations/001_base.sql`)).digest('hex'));

  // 4. Handler event == SUBSCRIPTIONS
  const handlers = read(`${dir}/src/events/handlers.js`);
  const found = [...handlers.matchAll(/\[EVENTS\.([A-Z_]+)\]/g)].map((m) => EVENTS[m[1]]);
  const subs = SUBSCRIPTIONS[key] || [];
  for (const e of subs) if (!found.includes(e)) fail(`${dir}: handler untuk event "${e}" (SUBSCRIPTIONS) tidak ditemukan.`);
  for (const e of found) if (!subs.includes(e)) fail(`${dir}: handler "${e}" tidak terdaftar di SUBSCRIPTIONS.${key} (ubah @arkela/contracts lebih dulu).`);

  // 5. Larangan di kode service
  for (const file of walk(path.join(ROOT, dir, 'src'))) {
    if (!file.endsWith('.js')) continue;
    const rel = path.relative(ROOT, file);
    const src = fs.readFileSync(file, 'utf8');
    for (const other of SERVICE_KEYS.filter((k) => k !== key)) {
      const o = SERVICES[other];
      if (src.includes(`${o.folder}/`) || src.includes(o.packageName) || src.includes(o.database)) fail(`${rel}: dilarang mengimpor/mengakses ${o.folder} atau ${o.database} secara langsung (pakai klien internal / event).`);
    }
    if (/\bexpress\(\)/.test(src)) fail(`${rel}: jangan membuat express() sendiri; pakai bootstrapService/createServiceApp dari @arkela/common.`);
    if (/new\s+Pool\(|require\(['"]pg['"]\)/.test(src)) fail(`${rel}: jangan membuat koneksi pg sendiri; pakai deps.db dari @arkela/common.`);
    if (/require\(['"]amqplib['"]\)/.test(src)) fail(`${rel}: jangan memakai amqplib langsung; pakai enqueueEvent() / handlers.`);
    if (/console\.log\(/.test(src)) fail(`${rel}: gunakan logger (req.log / deps.logger), bukan console.log.`);
    for (const m of src.matchAll(/['"`]([a-z_]+\.[a-z_]+)['"`]/g)) {
      if (eventValues.has(m[1])) fail(`${rel}: nama event "${m[1]}" ditulis sebagai string; pakai EVENTS dari @arkela/contracts.`);
    }
    for (const p of otherPorts(key)) if (src.includes(`:${p}`)) fail(`${rel}: port ${p} milik service lain ditulis manual; pakai klien internal.`);
  }

  // 6. ID tugas di rute harus ada di 05-tugas.md
  const tugasPath = `task/${svc.taskFolder}/05-tugas.md`;
  if (!exists(tugasPath)) fail(`${tugasPath} hilang.`);
  else {
    const tugas = read(tugasPath);
    for (const file of walk(path.join(ROOT, dir, 'src'))) {
      for (const m of fs.readFileSync(file, 'utf8').matchAll(/notImplemented(?:Handler|Job)?\('([A-Z]+-\d+)'\)/g)) {
        if (!m[1].startsWith(svc.codePrefix)) fail(`${path.relative(ROOT, file)}: ID tugas ${m[1]} bukan milik ${svc.folder} (prefiks ${svc.codePrefix}).`);
        if (!tugas.includes(`| ${m[1]} |`)) fail(`${path.relative(ROOT, file)}: ID tugas ${m[1]} tidak ada di ${tugasPath}.`);
      }
    }
  }
  for (const f of ['PRD.md', '01-database.md', '02-api.md', '03-events.md', '04-aturan-bisnis.md', '05-tugas.md']) {
    if (!exists(`task/${svc.taskFolder}/${f}`)) fail(`task/${svc.taskFolder}/${f} hilang.`);
  }
}
if (baseHashes.size > 1) fail('migrations/001_base.sql berbeda antar service. Berkas ini milik fondasi dan harus identik.');

// 7. Migrasi yang sudah ada di main tidak boleh diubah (dicek di CI dengan git diff; di sini cek penamaan)
for (const key of SERVICE_KEYS) {
  const dir = path.join(ROOT, 'services', SERVICES[key].folder, 'migrations');
  if (!fs.existsSync(dir)) continue;
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql'));
  const nums = files.map((f) => f.slice(0, 3));
  for (const f of files) if (!/^\d{3}_[a-z0-9_]+\.sql$/.test(f)) fail(`services/${SERVICES[key].folder}/migrations/${f}: format nama harus NNN_deskripsi.sql`);
  if (new Set(nums).size !== nums.length) fail(`services/${SERVICES[key].folder}/migrations: nomor migrasi ganda.`);
}

if (problems.length) {
  console.error(`\n✗ Pemeriksaan konsistensi GAGAL (${problems.length} masalah):\n`);
  for (const p of problems) console.error(`  - ${p}`);
  console.error('\nLihat CLAUDE.md bagian "Aturan anti-duplikasi & anti-bentrok".\n');
  process.exit(1);
}
console.log(`✓ Struktur konsisten: ${SERVICE_KEYS.length} service, kontrak event & rute sesuai, tidak ada akses lintas service.`);
