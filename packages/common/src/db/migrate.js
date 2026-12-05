'use strict';

const fs = require('node:fs');
const path = require('node:path');

/**
 * Menjalankan berkas SQL di folder migrations/ secara berurutan (001_, 002_, ...).
 * Riwayat disimpan di tabel schema_migrations. Setiap berkas dijalankan dalam satu transaksi.
 * ATURAN: berkas migrasi yang sudah di-merge ke main TIDAK BOLEH diubah; buat berkas baru.
 */
async function runMigrations(db, dir, logger = console) {
  await db.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`);
  const files = fs.readdirSync(dir).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();
  const { rows } = await db.query('SELECT version FROM schema_migrations');
  const applied = new Set(rows.map((r) => r.version));
  let count = 0;
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    await db.withTransaction(async (client) => {
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
    });
    logger.info({ file }, 'migrasi diterapkan');
    count += 1;
  }
  return count;
}

module.exports = { runMigrations };
