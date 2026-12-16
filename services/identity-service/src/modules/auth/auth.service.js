'use strict';

const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const { ROLES, EVENTS } = require('@arkela/contracts');
const { AppError, errors, sha256, safeEqual, uuidv7, enqueueEvent } = require('@arkela/common');
const repo = require('./auth.repository');
const { issueMagicLink } = require('../../magic-link');
const totp = require('../../totp');

const MAX_ATTEMPTS = 5; // SRS Tabel 3.2
const LOCK_MINUTES = 15;
const OTP_TTL_MS = 5 * 60 * 1000; // OTP berlaku 5 menit
const OTP_MAX_REQUESTS = 3; // per nomor
const OTP_WINDOW_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5; // percobaan salah per OTP
// Hash bcrypt tiruan agar waktu respons sama ketika email tidak terdaftar (mencegah enumerasi akun).
const DUMMY_HASH = bcrypt.hashSync('arkela-dummy-password', 12);

const otpHash = (tenantId, phone, code) => sha256(`${tenantId}:${phone}:${code}`);

function createAuthService({ db, tokens }) {
  async function withUserAccess(client, user) {
    return { ...user, ...(await repo.loadAccess(client, user.id)) };
  }

  /**
   * IDN-20 2FA TOTP wajib untuk Super Admin (setelah kata sandi benar).
   * - Belum aktif : rahasia sementara dibuat/diambil lalu dikembalikan (galat 403, details.totp_setup); 2FA aktif
   *                 begitu login berikutnya membawa totp_code yang benar. Tanpa TOTP, Super Admin tidak pernah mendapat token.
   * - Sudah aktif : totp_code wajib & harus benar; langkah waktu yang sama tidak bisa dipakai dua kali.
   * @returns {Promise<null | AppError>} galat yang harus dilempar SETELAH transaksi di-commit (null = lolos)
   */
  async function enforceTotp(client, user, { totpCode, audit }) {
    const enabled = Boolean(user.totp_enabled_at);
    if (!totpCode) {
      if (enabled) {
        await audit(false);
        return new AppError('INVALID_CREDENTIALS', 'Kode TOTP wajib diisi.', { totp_required: true });
      }
      let secret = user.totp_secret_enc ? totp.decryptSecret(user.totp_secret_enc) : null;
      if (!secret) {
        secret = totp.generateSecret();
        await repo.savePendingTotp(client, { userId: user.id, secretEnc: totp.encryptSecret(secret) });
      }
      await audit(false);
      return new AppError('FORBIDDEN', 'Super Admin wajib mengaktifkan 2FA TOTP. Pindai kode lalu masuk dengan totp_code.', {
        totp_setup: { secret, otpauth_uri: totp.otpauthUri({ secret, account: user.email }) },
      });
    }
    if (!user.totp_secret_enc) {
      await audit(false);
      return new AppError('INVALID_CREDENTIALS', 'Kode TOTP salah.', { totp_required: true });
    }
    const step = totp.verifyTotp(totp.decryptSecret(user.totp_secret_enc), totpCode, { lastStep: user.totp_last_step });
    if (step === null) {
      await repo.registerFailedLogin(client, user.id, { maxAttempts: MAX_ATTEMPTS, lockMinutes: LOCK_MINUTES });
      await audit(false);
      return new AppError('INVALID_CREDENTIALS', 'Kode TOTP salah.', { totp_required: true });
    }
    await repo.markTotpUsed(client, { userId: user.id, step, enable: !enabled });
    return null;
  }

  /** IDN-01 Login email + kata sandi (+ TOTP untuk Super Admin, IDN-20). tenantId null = Konsol Platform. */
  async function login({ tenantId, email, password, deviceLabel, totpCode, ip, userAgent }) {
    const outcome = await db.withTransaction(async (client) => {
      const user = await repo.findUserByEmail(client, { tenantId, email });
      const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
      const audit = (success, u = user) => repo.insertLoginAudit(client, { userId: u && u.id, tenantId, method: 'password', success, ip, userAgent });

      if (!user) {
        await audit(false);
        return { error: new AppError('INVALID_CREDENTIALS') };
      }
      if (user.locked_until && new Date(user.locked_until) > new Date()) {
        return { error: new AppError('ACCOUNT_LOCKED', `Akun terkunci sampai ${new Date(user.locked_until).toISOString()}.`, { locked_until: user.locked_until }) };
      }
      if (!ok) {
        await repo.registerFailedLogin(client, user.id, { maxAttempts: MAX_ATTEMPTS, lockMinutes: LOCK_MINUTES });
        await audit(false);
        return { error: new AppError('INVALID_CREDENTIALS') };
      }
      if (user.status !== 'active') return { error: new AppError('FORBIDDEN', 'Akun tidak aktif.') };

      const full = await withUserAccess(client, user);
      if (!tenantId && !full.roles.includes(ROLES.SUPER_ADMIN)) return { error: new AppError('INVALID_CREDENTIALS') };

      if (full.roles.includes(ROLES.SUPER_ADMIN)) {
        const denied = await enforceTotp(client, user, { totpCode, audit });
        if (denied) return { error: denied };
      }

      await repo.registerSuccessfulLogin(client, user.id);
      await audit(true);
      const { response } = await tokens.issueUserTokens(client, full, { deviceLabel });
      return { response };
    });
    // Penghitung gagal, audit, dan rahasia TOTP sementara harus di-COMMIT sebelum galat dikembalikan.
    if (outcome.error) throw outcome.error;
    return outcome.response;
  }

  /**
   * IDN-02 Minta OTP untuk Tentor. Pemanggil SELALU menjawab 202 (nomor tidak dapat ditebak):
   * nomor yang tidak terdaftar sebagai tentor aktif juga dihitung dalam batas laju lewat baris "bayangan"
   * (langsung consumed, tanpa event) sehingga RATE_LIMITED muncul seragam untuk semua nomor.
   */
  async function requestOtp({ tenantId, phone, requestId }) {
    return db.withTransaction(async (client) => {
      await repo.lockOtpScope(client, { tenantId, phone });
      const recent = await repo.countRecentOtps(client, { tenantId, phone, windowMinutes: OTP_WINDOW_MINUTES });
      if (recent >= OTP_MAX_REQUESTS) {
        throw new AppError('RATE_LIMITED', 'Terlalu banyak permintaan OTP. Coba lagi beberapa menit lagi.');
      }
      const tutor = await repo.findTutorByPhone(client, { tenantId, phone });
      const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
      const expiresAt = new Date(Date.now() + OTP_TTL_MS);
      await repo.insertOtp(client, { id: uuidv7(), tenantId, phone, codeHash: otpHash(tenantId, phone, code), expiresAt, consumed: !tutor });
      if (tutor) {
        await enqueueEvent(client, {
          producer: 'identity',
          type: EVENTS.AUTH_OTP_REQUESTED,
          tenantId,
          requestId,
          data: { phone, code, expires_at: expiresAt.toISOString() },
        });
      }
    });
  }

  /** IDN-03 Tukar OTP dengan token. Maks. 5 percobaan salah per OTP; sekali pakai. */
  async function verifyOtp({ tenantId, phone, code, deviceLabel, ip, userAgent }) {
    const outcome = await db.withTransaction(async (client) => {
      const user = await repo.findTutorByPhone(client, { tenantId, phone });
      const otp = user ? await repo.findActiveOtp(client, { tenantId, phone }) : null;
      const audit = (success) => repo.insertLoginAudit(client, { userId: user && user.id, tenantId, method: 'otp', success, ip, userAgent });
      if (!user || !otp) {
        await audit(false);
        return { error: new AppError('INVALID_CREDENTIALS', 'Kode OTP salah atau kedaluwarsa.') };
      }
      if (otp.attempts >= OTP_MAX_ATTEMPTS) {
        return { error: new AppError('RATE_LIMITED', 'Terlalu banyak percobaan. Minta kode OTP baru.') };
      }
      if (!safeEqual(otp.code_hash, otpHash(tenantId, phone, code))) {
        await repo.incrementOtpAttempts(client, otp.id);
        await audit(false);
        return { error: new AppError('INVALID_CREDENTIALS', 'Kode OTP salah atau kedaluwarsa.') };
      }
      await repo.consumeOtp(client, otp.id);
      const full = await withUserAccess(client, user);
      await repo.registerSuccessfulLogin(client, user.id);
      await audit(true);
      const { response } = await tokens.issueUserTokens(client, full, { deviceLabel });
      return { response };
    });
    // Penambahan percobaan & audit gagal harus tersimpan (COMMIT) sebelum galat dikembalikan.
    if (outcome.error) throw outcome.error;
    return outcome.response;
  }

  /** IDN-04 Tukar magic link (sekali pakai, 24 jam, dapat dicabut) dengan token sesi portal. */
  async function consumeMagicLink({ tenantId, token, deviceLabel, ip, userAgent }) {
    return db.withTransaction(async (client) => {
      const row = await repo.findMagicLinkForUpdate(client, sha256(token));
      // Tenant dari gateway harus cocok; selain itu dijawab sama seperti token tak dikenal.
      if (!row || (tenantId && row.tenant_id !== tenantId)) throw new AppError('TOKEN_INVALID');
      if (row.revoked_at) throw new AppError('TOKEN_REVOKED');
      if (row.consumed_at) throw new AppError('TOKEN_INVALID', 'Tautan sudah dipakai.');
      if (new Date(row.expires_at) < new Date()) throw new AppError('TOKEN_EXPIRED');
      if (!['invited', 'active'].includes(row.user_status)) throw new AppError('TOKEN_REVOKED');

      await repo.consumeMagicLink(client, row.id);
      await repo.activateUser(client, row.user_id);
      const user = await withUserAccess(client, await repo.findUserById(client, row.user_id));
      await repo.registerSuccessfulLogin(client, user.id);
      await repo.insertLoginAudit(client, { userId: user.id, tenantId: user.tenant_id, method: 'magic_link', success: true, ip, userAgent });
      const { response } = await tokens.issueUserTokens(client, user, { deviceLabel });
      return response;
    });
  }

  /** IDN-07 Terbitkan magic link untuk Orang Tua/Siswa; tautan lama yang belum dipakai dicabut. */
  async function issueFamilyMagicLink({ tenantId, userId, requestId }) {
    return db.withTransaction(async (client) => {
      const user = await repo.findFamilyUser(client, { tenantId, userId });
      if (!user) throw errors.notFound('Pengguna');
      if (!['invited', 'active'].includes(user.status)) throw errors.forbidden('Akun tidak aktif.');
      if (!user.phone) throw errors.badRequest('Pengguna belum memiliki nomor WhatsApp.');
      await repo.revokeOutstandingMagicLinks(client, user.id);
      const { expiresAt } = await issueMagicLink(client, { user, tenantId, requestId });
      return { expires_at: expiresAt.toISOString() };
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

  return { login, requestOtp, verifyOtp, consumeMagicLink, issueFamilyMagicLink, refresh, logout, me };
}

module.exports = { createAuthService };
