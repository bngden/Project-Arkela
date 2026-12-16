'use strict';

/**
 * Akses data modul "settings". Tabel settings, branches, tenant_feature_overrides ber-RLS:
 * panggil hanya dengan client dari db.withTenant(). tenants/plans/feature_flags tanpa RLS.
 */

/** Baris kebijakan tingkat tenant (branch_id NULL) dan, bila diberikan, milik cabang itu. */
async function listSettings(client, { tenantId, branchId }) {
  const { rows } = await client.query(
    `SELECT branch_id, key, value
       FROM settings
      WHERE tenant_id = $1 AND (branch_id IS NULL OR branch_id = $2::uuid)`,
    [tenantId, branchId || null],
  );
  return rows;
}

async function branchExists(client, { tenantId, branchId }) {
  const { rows } = await client.query('SELECT 1 FROM branches WHERE id = $1 AND tenant_id = $2', [branchId, tenantId]);
  return rows.length > 0;
}

async function upsertSetting(client, { tenantId, branchId, key, value, userId }) {
  await client.query(
    `INSERT INTO settings (tenant_id, branch_id, key, value, updated_by)
     VALUES ($1, $2, $3, $4::jsonb, $5)
     ON CONFLICT (tenant_id, branch_id, key)
     DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    [tenantId, branchId || null, key, JSON.stringify(value), userId || null],
  );
}

async function findTenantPlan(client, tenantId) {
  const { rows } = await client.query(
    'SELECT p.modules FROM tenants t JOIN plans p ON p.id = t.plan_id WHERE t.id = $1',
    [tenantId],
  );
  return rows[0] || null;
}

async function listFlags(client) {
  const { rows } = await client.query('SELECT code, description, default_enabled FROM feature_flags ORDER BY code');
  return rows;
}

async function listOverrides(client, tenantId) {
  const { rows } = await client.query('SELECT flag_code, enabled FROM tenant_feature_overrides WHERE tenant_id = $1', [tenantId]);
  return rows;
}

module.exports = { listSettings, branchExists, upsertSetting, findTenantPlan, listFlags, listOverrides };
