'use strict';

/**
 * Akses data modul "branches". branches & rooms ber-RLS: panggil dengan client dari db.withTenant().
 * Filter tenant_id tetap eksplisit sebagai lapisan kedua.
 */

const BRANCH_COLUMNS = 'id, code, name, address, latitude, longitude, opening_hours, is_active, created_at';

async function listBranches(client, { tenantId, branchIds, cursor, limit }) {
  const { rows } = await client.query(
    `SELECT ${BRANCH_COLUMNS}
       FROM branches
      WHERE tenant_id = $1
        AND ($2::uuid[] IS NULL OR id = ANY($2))
        AND ($3::uuid IS NULL OR id < $3)
      ORDER BY id DESC
      LIMIT $4`,
    [tenantId, branchIds, cursor || null, limit + 1],
  );
  return rows;
}

async function findBranch(client, { tenantId, id }) {
  const { rows } = await client.query(`SELECT ${BRANCH_COLUMNS} FROM branches WHERE id = $1 AND tenant_id = $2`, [id, tenantId]);
  return rows[0] || null;
}

async function findBranchForUpdate(client, { tenantId, id }) {
  const { rows } = await client.query(`SELECT ${BRANCH_COLUMNS} FROM branches WHERE id = $1 AND tenant_id = $2 FOR UPDATE`, [id, tenantId]);
  return rows[0] || null;
}

/** Mengunci baris tenant agar pengecekan batas paket tidak balapan; tenants/plans tanpa RLS. */
async function lockTenantLimits(client, tenantId) {
  const { rows } = await client.query(
    `SELECT t.id, p.max_branches
       FROM tenants t JOIN plans p ON p.id = t.plan_id
      WHERE t.id = $1
      FOR UPDATE OF t`,
    [tenantId],
  );
  return rows[0] || null;
}

async function countActiveBranches(client, tenantId) {
  const { rows } = await client.query('SELECT count(*)::int AS n FROM branches WHERE tenant_id = $1 AND is_active', [tenantId]);
  return rows[0].n;
}

async function insertBranch(client, b) {
  const { rows } = await client.query(
    `INSERT INTO branches (id, tenant_id, code, name, address, latitude, longitude, opening_hours)
     VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8::jsonb, '{}'::jsonb))
     RETURNING ${BRANCH_COLUMNS}`,
    [b.id, b.tenantId, b.code, b.name, b.address ?? null, b.latitude ?? null, b.longitude ?? null, b.openingHours ? JSON.stringify(b.openingHours) : null],
  );
  return rows[0];
}

/** Hanya kolom yang dikirim yang diubah (patch parsial); nama kolom berasal dari daftar putih tetap. */
const PATCHABLE = { name: 'name', address: 'address', latitude: 'latitude', longitude: 'longitude', is_active: 'is_active' };

async function updateBranch(client, { tenantId, id, patch }) {
  const sets = [];
  const params = [id, tenantId];
  for (const [field, column] of Object.entries(PATCHABLE)) {
    if (patch[field] !== undefined) {
      params.push(patch[field]);
      sets.push(`${column} = $${params.length}`);
    }
  }
  if (patch.opening_hours !== undefined) {
    params.push(JSON.stringify(patch.opening_hours));
    sets.push(`opening_hours = $${params.length}::jsonb`);
  }
  const { rows } = await client.query(
    `UPDATE branches SET ${sets.join(', ')} WHERE id = $1 AND tenant_id = $2 RETURNING ${BRANCH_COLUMNS}`,
    params,
  );
  return rows[0] || null;
}

async function insertRoom(client, { id, tenantId, branchId, name, capacity }) {
  const { rows } = await client.query(
    `INSERT INTO rooms (id, tenant_id, branch_id, name, capacity)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, branch_id, name, capacity, is_active`,
    [id, tenantId, branchId, name, capacity],
  );
  return rows[0];
}

async function listRooms(client, { tenantId, branchId }) {
  const { rows } = await client.query(
    'SELECT id, branch_id, name, capacity FROM rooms WHERE tenant_id = $1 AND branch_id = $2 ORDER BY name', [tenantId, branchId],
  );
  return rows;
}

module.exports = { listRooms, listBranches, findBranch, findBranchForUpdate, lockTenantLimits, countActiveBranches, insertBranch, updateBranch, insertRoom };
