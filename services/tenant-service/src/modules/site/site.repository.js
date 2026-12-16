'use strict';

/** Akses data modul "site". site_settings ber-RLS (client dari db.withTenant); tenants tanpa RLS. */

async function findTenantPublic(client, tenantId) {
  const { rows } = await client.query('SELECT id, name, slug, status, city, brand_color FROM tenants WHERE id = $1', [tenantId]);
  return rows[0] || null;
}

async function findSite(client, tenantId) {
  const { rows } = await client.query(
    `SELECT tagline, about, contact_phone, contact_email, hero_image_key, sections, updated_at
       FROM site_settings WHERE tenant_id = $1`,
    [tenantId],
  );
  return rows[0] || null;
}

const COLUMNS = ['tagline', 'about', 'contact_phone', 'contact_email', 'hero_image_key'];

/** Upsert parsial: hanya field yang dikirim yang berubah (nama kolom dari daftar putih tetap). */
async function upsertSite(client, { tenantId, patch }) {
  const cols = COLUMNS.filter((c) => patch[c] !== undefined);
  const params = [tenantId];
  const insertCols = ['tenant_id'];
  const insertVals = ['$1'];
  const sets = [];
  for (const c of cols) {
    params.push(patch[c]);
    insertCols.push(c);
    insertVals.push(`$${params.length}`);
    sets.push(`${c} = EXCLUDED.${c}`);
  }
  if (patch.sections !== undefined) {
    params.push(JSON.stringify(patch.sections));
    insertCols.push('sections');
    insertVals.push(`$${params.length}::jsonb`);
    sets.push('sections = EXCLUDED.sections');
  }
  const { rows } = await client.query(
    `INSERT INTO site_settings (${insertCols.join(', ')}) VALUES (${insertVals.join(', ')})
     ON CONFLICT (tenant_id) DO UPDATE SET ${sets.join(', ')}, updated_at = now()
     RETURNING tagline, about, contact_phone, contact_email, hero_image_key, sections, updated_at`,
    params,
  );
  return rows[0];
}

module.exports = { findTenantPublic, findSite, upsertSite };
