'use strict';

const bcrypt = require('bcryptjs');
const { ROLES } = require('@arkela/contracts');
const { AppError, sha256 } = require('@arkela/common');
const repo = require('./auth.repository');

const MAX_ATTEMPTS = 5; // SRS Tabel 3.2
const LOCK_MINUTES = 15;
// Hash bcrypt tiruan agar waktu respons sama ketika email tidak terdaftar (mencegah enumerasi akun).
const DUMMY_HASH = bcrypt.hashSync('arkela-dummy-password', 12);

function createAuthService({ db, tokens }) {
  async function withUserAccess(client, user) {
    return { ...user, ...(await repo.loadAccess(client, user.id)) };
  }

  /** IDN-01 Login email + kata sandi. tenantId null = Konsol Platform (hanya super_admin). */
  async function login({ tenantId, email, password, deviceLabel, ip, userAgent }) {
    return db.withTransaction(async (client) => {
      const user = await repo.findUserByEmail(client, { tenantId, email });
      const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
      const audit = (success, u = user) => repo.insertLoginAudit(client, { userId: u && u.id, tenantId, method: 'password', success, ip, userAgent });

      if (!user) {
        await audit(false);
        throw new AppError('INVALID_CREDENTIALS');
      }
      if (user.locked_until && new Date(user.locked_until) > new Date()) {
        throw new AppError('ACCOUNT_LOCKED', `Akun terkunci sampai ${new Date(user.locked_until).toISOString()}.`, { locked_until: user.locked_until });
      }
      if (!ok) {
        await repo.registerFailedLogin(client, user.id, { maxAttempts: MAX_ATTEMPTS, lockMinutes: LOCK_MINUTES });
        await audit(false);
        throw new AppError('INVALID_CREDENTIALS');
      }
      if (user.status !== 'active') throw new AppError('FORBIDDEN', 'Akun tidak aktif.');

      const full = await withUserAccess(client, user);
      if (!tenantId && !full.roles.includes(ROLES.SUPER_ADMIN)) throw new AppError('INVALID_CREDENTIALS');

      await repo.registerSuccessfulLogin(client, user.id);
      await audit(true);
      const { response } = await tokens.issueUserTokens(client, full, { deviceLabel });
      return response;
    });
  }

  /** IDN-05 Rotasi refresh token + deteksi pemakaian ulang. */
  async function refresh({ refreshToken, ip, userAgent }) {
    const outcome = await db.withTransaction(async (client) => {
      const row = await repo.findRefreshToken(client, sha256(refreshToken));
      if (!row) throw new AppError('TOKEN_INVALID');
      if (row.revoked_at) {
        // Token yang sudah dirotasi dipakai lagi => indikasi pencurian: cabut seluruh keluarga token.
        if (row.replaced_by) await repo.revokeFamily(client, row.family_id);
        return { revoked: true };
      }
      if (new Date(row.expires_at) < new Date()) throw new AppError('TOKEN_EXPIRED');
      if (row.user_status !== 'active') throw new AppError('TOKEN_REVOKED');

      const user = await withUserAccess(client, await repo.findUserById(client, row.user_id));
      const { id, response } = await tokens.issueUserTokens(client, user, { familyId: row.family_id, deviceLabel: row.device_label });
      await repo.revokeRefreshToken(client, row.id, id);
      await repo.insertLoginAudit(client, { userId: user.id, tenantId: user.tenant_id, method: 'refresh', success: true, ip, userAgent });
      return { response };
    });
    // Pencabutan keluarga harus tetap tersimpan (COMMIT) sebelum galat dikembalikan.
    if (outcome.revoked) throw new AppError('TOKEN_REVOKED');
    return outcome.response;
  }

  /** IDN-06 Logout: cabut token perangkat ini, atau semua perangkat. */
  async function logout({ userId, refreshToken, allDevices }) {
    return db.withTransaction(async (client) => {
      if (allDevices) return repo.revokeAllForUser(client, userId);
      if (!refreshToken) return null;
      const row = await repo.findRefreshToken(client, sha256(refreshToken));
      if (row && row.user_id === userId) await repo.revokeRefreshToken(client, row.id);
      return null;
    });
  }

  /** IDN-08 Profil login. */
  async function me(userId) {
    return db.withTransaction(async (client) => {
      const user = await repo.findUserById(client, userId);
      if (!user) throw new AppError('NOT_FOUND', 'Pengguna tidak ditemukan.');
      const access = await repo.loadAccess(client, userId);
      return {
        id: user.id,
        tenant_id: user.tenant_id,
        full_name: user.full_name,
        email: user.email,
        phone: user.phone,
        status: user.status,
        last_login_at: user.last_login_at,
        ...access,
      };
    });
  }

  return { login, refresh, logout, me };
}

module.exports = { createAuthService };
