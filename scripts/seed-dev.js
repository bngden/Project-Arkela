#!/usr/bin/env node
'use strict';

/**
 * Data awal pengembangan (idempoten, aman dijalankan berulang):
 * - tenant_db  : tenant "demo" + Cabang Utama + konten situs
 * - identity_db: Super Admin, Owner, Admin, Tentor, Orang Tua (lihat scripts/seed-data.js)
 * Jalankan setelah migrasi: npm run migrate && npm run seed
 */
const bcrypt = require('bcryptjs');
const { loadConfig, createDb } = require('@arkela/common');
const SEED = require('./seed-data');

async function seedTenant() {
  const db = createDb(loadConfig('tenant').databaseUrl);
  try {
    await db.withSystem(async (c) => {
      const { rows } = await c.query("SELECT id FROM plans WHERE code = 'reguler'");
      await c.query(
        `INSERT INTO tenants (id, name, slug, status, plan_id, city, owner_user_id, owner_email, trial_ends_at)
         VALUES ($1, $2, $3, 'active', $4, 'Yogyakarta', $5, $6, NULL) ON CONFLICT (id) DO NOTHING`,
        [SEED.tenant.id, SEED.tenant.name, SEED.tenant.slug, rows[0].id, SEED.users.owner.id, SEED.users.owner.email],
      );
      await c.query(
        `INSERT INTO branches (id, tenant_id, code, name, address, latitude, longitude, opening_hours)
         VALUES ($1, $2, $3, $4, 'Jl. Contoh No. 1, Yogyakarta', $5, $6, $7) ON CONFLICT (id) DO NOTHING`,
        [SEED.branch.id, SEED.tenant.id, SEED.branch.code, SEED.branch.name, SEED.branch.latitude, SEED.branch.longitude,
          JSON.stringify({ 1: ['08:00', '21:00'], 2: ['08:00', '21:00'], 3: ['08:00', '21:00'], 4: ['08:00', '21:00'], 5: ['08:00', '21:00'], 6: ['08:00', '17:00'] })],
      );
      await c.query(
        `INSERT INTO site_settings (tenant_id, tagline, contact_phone) VALUES ($1, 'Belajar nyaman, hasil terukur', '6281200000000')
         ON CONFLICT (tenant_id) DO NOTHING`,
        [SEED.tenant.id],
      );
    });
    console.log('tenant_db: tenant demo siap');
  } finally {
    await db.close();
  }
}

async function seedIdentity() {
  const db = createDb(loadConfig('identity').databaseUrl);
  try {
    await db.withTransaction(async (c) => {
      for (const u of Object.values(SEED.users)) {
        const tenantId = u.tenant ? SEED.tenant.id : null;
        await c.query(
          `INSERT INTO users (id, tenant_id, email, phone, full_name, status) VALUES ($1, $2, $3, $4, $5, 'active')
           ON CONFLICT (id) DO NOTHING`,
          [u.id, tenantId, u.email, u.phone || null, u.name],
        );
        await c.query('INSERT INTO credentials (user_id, password_hash) VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING', [u.id, await bcrypt.hash(u.password, 12)]);
        await c.query(
          `INSERT INTO user_roles (user_id, role_id)
           SELECT $1, id FROM roles WHERE code = $2 AND tenant_id IS NULL ON CONFLICT DO NOTHING`,
          [u.id, u.role],
        );
        for (const p of u.perms || []) await c.query('INSERT INTO user_permissions VALUES ($1, $2) ON CONFLICT DO NOTHING', [u.id, p]);
        if (u.branch) await c.query('INSERT INTO staff_branch_assignments VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [u.id, SEED.tenant.id, SEED.branch.id]);
      }
    });
    console.log('identity_db: akun demo siap');
    for (const u of Object.values(SEED.users)) console.log(`  - ${u.role.padEnd(12)} ${u.email.padEnd(28)} ${u.password}`);
  } finally {
    await db.close();
  }
}

(async () => {
  await seedTenant();
  await seedIdentity();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
