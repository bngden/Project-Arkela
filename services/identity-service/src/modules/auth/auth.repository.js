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

/** IDN-20 Simpan rahasia TOTP yang belum diaktifkan (menunggu kode pertama). Tidak menimpa yang sudah aktif. */
async function savePendingTotp(client, { userId, secretEnc }) {
  await client.query('UPDATE users SET totp_secret_enc = $2, updated_at = now() WHERE id = $1 AND totp_enabled_at IS NULL', [userId, secretEnc]);
}

/** IDN-20 Catat langkah TOTP terakhir yang dipakai (anti pakai-ulang); enable=true mengaktifkan 2FA. */
async function markTotpUsed(client, { userId, step, enable }) {
  await client.query(
    'UPDATE users SET totp_last_step = $2, totp_enabled_at = CASE WHEN $3::boolean THEN now() ELSE totp_enabled_at END, updated_at = now() WHERE id = $1',
    [userId, step, enable],
  );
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

/** Tentor aktif di tenant berdasarkan nomor WhatsApp (login OTP). */
async function findTutorByPhone(client, { tenantId, phone }) {
  const { rows } = await client.query(
    `SELECT u.*
       FROM users u
      WHERE u.tenant_id = $1 AND u.phone = $2 AND u.status = 'active'
        AND EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.code = 'tutor')
      LIMIT 1`,
    [tenantId, phone],
  );
  return rows[0] || null;
}

/** Serialisasi permintaan OTP per (tenant, nomor) agar batas 3/10 menit tidak bisa dilewati paralel. */
async function lockOtpScope(client, { tenantId, phone }) {
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`otp:${tenantId}:${phone}`]);
}

async function countRecentOtps(client, { tenantId, phone, windowMinutes }) {
  const { rows } = await client.query(
    `SELECT count(*)::int AS n FROM otp_codes
      WHERE tenant_id = $1 AND phone = $2 AND created_at > now() - make_interval(mins => $3)`,
    [tenantId, phone, windowMinutes],
  );
  return rows[0].n;
}

/** consumed=true dipakai untuk baris "bayangan" (nomor tak terdaftar) agar hitungan laju seragam. */
async function insertOtp(client, { id, tenantId, phone, codeHash, expiresAt, consumed }) {
  await client.query(
    `INSERT INTO otp_codes (id, tenant_id, phone, code_hash, expires_at, consumed_at)
     VALUES ($1, $2, $3, $4, $5, CASE WHEN $6::boolean THEN now() ELSE NULL END)`,
    [id, tenantId, phone, codeHash, expiresAt, consumed],
  );
}

async function findActiveOtp(client, { tenantId, phone }) {
  const { rows } = await client.query(
    `SELECT id, code_hash, attempts FROM otp_codes
      WHERE tenant_id = $1 AND phone = $2 AND consumed_at IS NULL AND expires_at > now()
      ORDER BY created_at DESC LIMIT 1
      FOR UPDATE`,
    [tenantId, phone],
  );
  return rows[0] || null;
}

async function incrementOtpAttempts(client, id) {
  await client.query('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1', [id]);
}

async function consumeOtp(client, id) {
  await client.query('UPDATE otp_codes SET consumed_at = now() WHERE id = $1', [id]);
}

async function findMagicLinkForUpdate(client, tokenHash) {
  const { rows } = await client.query(
    `SELECT m.id, m.user_id, m.expires_at, m.consumed_at, m.revoked_at, u.tenant_id, u.status AS user_status
       FROM magic_link_tokens m JOIN users u ON u.id = m.user_id
      WHERE m.token_hash = $1
      FOR UPDATE OF m`,
    [tokenHash],
  );
  return rows[0] || null;
}

async function consumeMagicLink(client, id) {
  await client.query('UPDATE magic_link_tokens SET consumed_at = now() WHERE id = $1', [id]);
}

async function activateUser(client, userId) {
  await client.query("UPDATE users SET status = 'active', updated_at = now() WHERE id = $1 AND status = 'invited'", [userId]);
}

/** Target IDN-07: pengguna tenant berperan parent/student yang belum dinonaktifkan. */
async function findFamilyUser(client, { tenantId, userId }) {
  const { rows } = await client.query(
    `SELECT u.id, u.phone, u.status
       FROM users u
      WHERE u.id = $1 AND u.tenant_id = $2
        AND EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.code IN ('parent', 'student'))
      FOR UPDATE OF u`,
    [userId, tenantId],
  );
  return rows[0] || null;
}

/** Hanya satu magic link aktif per pengguna: tautan lama yang belum dipakai dicabut. */
async function revokeOutstandingMagicLinks(client, userId) {
  await client.query(
    'UPDATE magic_link_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL AND consumed_at IS NULL',
    [userId],
  );
}

module.exports = {
  findTutorByPhone,
  lockOtpScope,
  countRecentOtps,
  insertOtp,
  findActiveOtp,
  incrementOtpAttempts,
  consumeOtp,
  findMagicLinkForUpdate,
  consumeMagicLink,
  activateUser,
  findFamilyUser,
  revokeOutstandingMagicLinks,
  findUserByEmail,
  findUserById,
  loadAccess,
  registerFailedLogin,
  registerSuccessfulLogin,
  savePendingTotp,
  markTotpUsed,
  insertLoginAudit,
  findRefreshToken,
  revokeRefreshToken,
  revokeFamily,
  revokeAllForUser,
};
