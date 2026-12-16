'use strict';

/**
 * Akses data modul "users". Tabel identity TIDAK memakai RLS: setiap kueri WAJIB memfilter tenant_id eksplisit.
 */

const STAFF_ROLES = ['owner', 'admin'];

/** Staf = pengguna tenant berperan owner/admin, lengkap dengan peran, izin, dan cabang (agregat). */
async function listStaff(client, { tenantId, status, cursor, limit }) {
  const { rows } = await client.query(
    `SELECT u.id, u.full_name, u.email, u.phone, u.status, u.last_login_at, u.created_at,
            COALESCE((SELECT array_agg(r.code ORDER BY r.code) FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id), '{}') AS roles,
            COALESCE((SELECT array_agg(up.permission_code ORDER BY up.permission_code) FROM user_permissions up WHERE up.user_id = u.id), '{}') AS permissions,
            COALESCE((SELECT array_agg(sb.branch_id ORDER BY sb.branch_id) FROM staff_branch_assignments sb WHERE sb.user_id = u.id), '{}') AS branch_ids
       FROM users u
      WHERE u.tenant_id = $1
        AND EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.code = ANY($5::text[]))
        AND ($2::text IS NULL OR u.status = $2)
        AND ($3::uuid IS NULL OR u.id < $3)
      ORDER BY u.id DESC
      LIMIT $4`,
    [tenantId, status || null, cursor || null, limit + 1, STAFF_ROLES],
  );
  return rows;
}

/** Staf target dengan kunci baris; hanya pengguna tenant yang sama dan berperan staf. */
async function findStaffForUpdate(client, { tenantId, userId }) {
  const { rows } = await client.query(
    `SELECT u.id, u.status, u.token_version,
            COALESCE((SELECT array_agg(r.code) FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id), '{}') AS roles
       FROM users u
      WHERE u.id = $1 AND u.tenant_id = $2
        AND EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.code = ANY($3::text[]))
      FOR UPDATE OF u`,
    [userId, tenantId, STAFF_ROLES],
  );
  return rows[0] || null;
}

async function findSystemRole(client, code) {
  const { rows } = await client.query('SELECT id FROM roles WHERE tenant_id IS NULL AND code = $1', [code]);
  return rows[0] || null;
}

async function emailOrPhoneTaken(client, { tenantId, email, phone }) {
  const { rows } = await client.query(
    'SELECT 1 FROM users WHERE tenant_id = $1 AND (lower(email) = lower($2) OR phone = $3) LIMIT 1',
    [tenantId, email, phone],
  );
  return rows.length > 0;
}

async function insertUser(client, { id, tenantId, email, phone, fullName, status }) {
  const { rows } = await client.query(
    `INSERT INTO users (id, tenant_id, email, phone, full_name, status)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, email, phone, full_name, status`,
    [id, tenantId, email, phone || null, fullName, status],
  );
  return rows[0];
}

async function assignRole(client, userId, roleId) {
  await client.query('INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, roleId]);
}

/** Mengganti seluruh peran staf (hanya peran bawaan sistem). */
async function replaceRoles(client, userId, roleIds) {
  await client.query('DELETE FROM user_roles WHERE user_id = $1', [userId]);
  for (const roleId of roleIds) await assignRole(client, userId, roleId);
}

async function replacePermissions(client, userId, codes) {
  await client.query('DELETE FROM user_permissions WHERE user_id = $1', [userId]);
  for (const code of codes) {
    await client.query('INSERT INTO user_permissions (user_id, permission_code) VALUES ($1, $2)', [userId, code]);
  }
}

async function replaceBranches(client, { userId, tenantId, branchIds }) {
  await client.query('DELETE FROM staff_branch_assignments WHERE user_id = $1 AND tenant_id = $2', [userId, tenantId]);
  for (const branchId of branchIds) {
    await client.query('INSERT INTO staff_branch_assignments (user_id, tenant_id, branch_id) VALUES ($1, $2, $3)', [userId, tenantId, branchId]);
  }
}

/** Menaikkan token_version dan mengembalikan nilai barunya. */
async function bumpTokenVersion(client, userId) {
  const { rows } = await client.query(
    'UPDATE users SET token_version = token_version + 1, updated_at = now() WHERE id = $1 RETURNING token_version',
    [userId],
  );
  return rows[0].token_version;
}

async function setStatus(client, { userId, status }) {
  await client.query('UPDATE users SET status = $2, updated_at = now() WHERE id = $1', [userId, status]);
}

async function revokeAllRefreshTokens(client, userId) {
  await client.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
}

async function revokeAllMagicLinks(client, userId) {
  await client.query('UPDATE magic_link_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL AND consumed_at IS NULL', [userId]);
}

async function loadAccess(client, userId) {
  const roles = await client.query('SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = $1 ORDER BY r.code', [userId]);
  const perms = await client.query('SELECT permission_code FROM user_permissions WHERE user_id = $1 ORDER BY 1', [userId]);
  const branches = await client.query('SELECT branch_id FROM staff_branch_assignments WHERE user_id = $1 ORDER BY 1', [userId]);
  return {
    roles: roles.rows.map((r) => r.code),
    permissions: perms.rows.map((r) => r.permission_code),
    branch_ids: branches.rows.map((r) => r.branch_id),
  };
}

module.exports = {
  listStaff, findStaffForUpdate, findSystemRole, emailOrPhoneTaken, insertUser, assignRole, replaceRoles,
  replacePermissions, replaceBranches, bumpTokenVersion, setStatus, revokeAllRefreshTokens, revokeAllMagicLinks, loadAccess,
};
