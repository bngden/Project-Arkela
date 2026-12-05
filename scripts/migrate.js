#!/usr/bin/env node
'use strict';

/**
 * Menjalankan migrasi satu service atau semua service.
 *   node scripts/migrate.js scheduling
 *   node scripts/migrate.js all
 */
const path = require('node:path');
const { SERVICES, SERVICE_KEYS } = require('@arkela/contracts');
const { loadConfig, createDb, runMigrations, createLogger } = require('@arkela/common');

async function migrate(key) {
  const config = loadConfig(key);
  const logger = createLogger({ service: key, level: 'info' });
  const db = createDb(config.databaseUrl, { logger });
  try {
    const n = await runMigrations(db, path.join(__dirname, '..', 'services', SERVICES[key].folder, 'migrations'), logger);
    logger.info({ applied: n }, `migrasi ${key} selesai`);
  } finally {
    await db.close();
  }
}

(async () => {
  const arg = process.argv[2];
  const keys = arg === 'all' ? SERVICE_KEYS : [arg];
  if (!arg || keys.some((k) => !SERVICES[k])) {
    console.error(`Pemakaian: node scripts/migrate.js <${SERVICE_KEYS.join('|')}|all>`);
    process.exit(1);
  }
  for (const k of keys) await migrate(k);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
