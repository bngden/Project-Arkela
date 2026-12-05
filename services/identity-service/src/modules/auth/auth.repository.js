'use strict';

/**
 * Akses data autentikasi. Tabel identity TIDAK memakai RLS,
 * jadi setiap kueri WAJIB memfilter tenant_id secara eksplisit.
 */

async function findUserByEmail(client, { tenantId, email }) {
  const { rows } = await client.query(
    `SELECT u.*, c.password_hash
       FROM users u
       JOIN credentials c ON c.user_id = u.id
      WHERE lower(u.email) = lower($1)
        AND (($2::uuid IS NULL AND u.tenant_id IS NULL) OR u.tenant_id = $2::uuid)
      LIMIT 1`,
    [email, tenantId],
  );
  return rows[0] || null;
}

async function findUserById(client, userId) {
  const { rows } = await client.query('SELECT * FROM users WHERE id = $1', [userId]);
  return rows[0] || null;
}

/** Peran, izin tambahan, dan cabang — dipakai untuk klaim JWT. */
async function loadAccess(client, userId) {
  const roles = await client.query(
    'SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = $1 ORDER BY r.code',
    [userId],
  );
  const perms = await client.query('SELECT permission_code FROM user_permissions WHERE user_id = $1 ORDER BY 1', [userId]);
  const branches = await client.query('SELECT branch_id FROM staff_branch_assignments WHERE user_id = $1 ORDER BY 1', [userId]);
  return {
    roles: roles.rows.map((r) => r.code),
    perms: perms.rows.map((r) => r.permission_code),
    branch_ids: branches.rows.map((r) => r.branch_id),
  };
}

async function registerFailedLogin(client, userId, { maxAttempts, lockMinutes }) {
  const { rows } = await client.query(
    `UPDATE users
        SET failed_login_count = CASE WHEN failed_login_count + 1 >= $2 THEN 0 ELSE failed_login_count + 1 END,
            locked_until = CASE WHEN failed_login_count + 1 >= $2 THEN now() + make_interval(mins => $3) ELSE locked_until END,
            updated_at = now()
      WHERE id = $1
      RETURNING locked_until`,
    [userId, maxAttempts, lockMinutes],
  );
  return rows[0];
}

async function registerSuccessfulLogin(client, userId) {
  await client.query('UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = now(), updated_at = now() WHERE id = $1', [userId]);
}

async function insertLoginAudit(client, { userId, tenantId, method, success, ip, userAgent }) {
  await client.query(
    'INSERT INTO login_audits (user_id, tenant_id, method, success, ip, user_agent) VALUES ($1, $2, $3, $4, $5, $6)',
    [userId, tenantId, method, success, ip || null, userAgent || null],
  );
}

async function findRefreshToken(client, tokenHash) {
  const { rows } = await client.query(
    `SELECT rt.*, u.status AS user_status
       FROM refresh_tokens rt JOIN users u ON u.id = rt.user_id
      WHERE rt.token_hash = $1
      FOR UPDATE OF rt`,
    [tokenHash],
  );
  return rows[0] || null;
}

async function revokeRefreshToken(client, id, replacedBy = null) {
  await client.query('UPDATE refresh_tokens SET revoked_at = now(), replaced_by = $2 WHERE id = $1 AND revoked_at IS NULL', [id, replacedBy]);
}

async function revokeFamily(client, familyId) {
  await client.query('UPDATE refresh_tokens SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL', [familyId]);
}

async function revokeAllForUser(client, userId) {
  await client.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
}

module.exports = {
  findUserByEmail,
  findUserById,
  loadAccess,
  registerFailedLogin,
  registerSuccessfulLogin,
  insertLoginAudit,
  findRefreshToken,
  revokeRefreshToken,
  revokeFamily,
  revokeAllForUser,
};
