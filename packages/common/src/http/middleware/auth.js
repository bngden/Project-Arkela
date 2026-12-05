'use strict';

const { TOKEN_TYPES, ROLES } = require('@arkela/contracts');
const { verifyJwt, createJwksKeyProvider } = require('../../auth/jwt');
const { AppError, errors } = require('../../errors');
const { asyncHandler } = require('./asyncHandler');

let settings = null;

/**
 * Dipanggil sekali saat bootstrap (otomatis oleh bootstrapService).
 * Bisa diberi getKey sendiri (dipakai Identity Service & pengujian).
 */
function configureAuth({ jwksUrl, issuer, audience, getKey }) {
  settings = { issuer, audience, getKey: getKey || createJwksKeyProvider(jwksUrl) };
}

function toAuthContext(payload, req) {
  if (payload.typ === TOKEN_TYPES.SERVICE) {
    return {
      type: TOKEN_TYPES.SERVICE,
      serviceKey: payload.sub,
      scope: String(payload.scope || '').split(' ').filter(Boolean),
      // token layanan boleh membawa tenant melalui header dari pemanggil internal
      tenantId: req.get('X-Tenant-Id') || null,
      roles: [],
      perms: [],
      branchIds: [],
    };
  }
  return {
    type: TOKEN_TYPES.USER,
    userId: payload.sub,
    tenantId: payload.tid || null,
    roles: payload.roles || [],
    perms: payload.perms || [],
    branchIds: payload.bids || [],
    tokenVersion: payload.tv,
    jti: payload.jti,
  };
}

/**
 * Verifikasi Bearer JWT. Mengisi req.auth dan req.tenantId.
 * authenticate({ optional: true }) -> lanjut tanpa error bila token tidak ada.
 */
function authenticate({ optional = false } = {}) {
  return asyncHandler(async (req, _res, next) => {
    if (!settings) throw new Error('configureAuth() belum dipanggil');
    const header = req.get('Authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) {
      if (optional) return next();
      throw new AppError('UNAUTHENTICATED');
    }
    const payload = await verifyJwt(token, settings);
    req.auth = toAuthContext(payload, req);
    req.tenantId = req.auth.tenantId;
    next();
  });
}

/** Hanya pengguna dengan salah satu peran ini. */
function requireRoles(...roles) {
  const allowed = roles.flat();
  return (req, _res, next) => {
    if (!req.auth || req.auth.type !== TOKEN_TYPES.USER) return next(new AppError('UNAUTHENTICATED'));
    if (!req.auth.roles.some((r) => allowed.includes(r))) return next(errors.forbidden(undefined, { required_roles: allowed }));
    next();
  };
}

/** Owner otomatis lolos; Admin harus memiliki izin tambahan (perms) dari Owner. */
function requirePermission(perm) {
  return (req, _res, next) => {
    const a = req.auth;
    if (!a || a.type !== TOKEN_TYPES.USER) return next(new AppError('UNAUTHENTICATED'));
    if (a.roles.includes(ROLES.OWNER) || a.perms.includes(perm)) return next();
    next(errors.forbidden(undefined, { required_permission: perm }));
  };
}

/** Untuk endpoint /internal/*: hanya token layanan (opsional: scope tertentu). */
function requireService(scope) {
  return (req, _res, next) => {
    const a = req.auth;
    if (!a || a.type !== TOKEN_TYPES.SERVICE) return next(errors.forbidden('Endpoint internal hanya untuk token layanan.'));
    if (scope && !a.scope.includes(scope)) return next(errors.forbidden(undefined, { required_scope: scope }));
    next();
  };
}

/**
 * Untuk endpoint PUBLIK yang butuh tenant (situs publik, login, formulir pendaftaran):
 * tenant diambil dari header X-Tenant-Id yang diisi API Gateway hasil resolusi host.
 * Gateway selalu menghapus header kiriman klien, jadi nilai ini tepercaya di jaringan internal.
 */
function tenantFromGateway({ required = false } = {}) {
  return (req, _res, next) => {
    req.tenantId = req.get('X-Tenant-Id') || null;
    if (required && !req.tenantId) return next(errors.badRequest('Konteks tenant tidak ditemukan (akses melalui domain lembaga).'));
    next();
  };
}

/** Wajib ada konteks tenant (dari token pengguna atau header X-Tenant-Id pada token layanan). */
function requireTenant() {
  return (req, _res, next) => (req.tenantId ? next() : next(errors.badRequest('Konteks tenant tidak ditemukan.')));
}

/**
 * Cakupan cabang Admin/Manajer (SRS Bab 3.3 butir 5).
 * Mengembalikan null bila pengguna boleh melihat semua cabang (Owner).
 */
function branchScope(req) {
  const a = req.auth;
  if (!a || a.roles.includes(ROLES.OWNER)) return null;
  return a.branchIds;
}

module.exports = { configureAuth, authenticate, requireRoles, requirePermission, requireService, requireTenant, tenantFromGateway, branchScope };
