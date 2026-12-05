'use strict';

const { ROLES, TOKEN_TYPES } = require('@arkela/contracts');

/**
 * Keputusan akses gateway (fungsi murni, mudah diuji).
 * @returns {null | {code: string, message?: string}} null = boleh diteruskan
 */
function authorizeRequest({ route, auth, tenant }) {
  if (!route) return { code: 'ROUTE_NOT_FOUND' };
  if (route.access === 'public') return null;
  if (!auth) return { code: 'UNAUTHENTICATED' };
  if (auth.typ === TOKEN_TYPES.SERVICE) return { code: 'FORBIDDEN', message: 'Token layanan tidak boleh dipakai dari luar.' };
  const roles = auth.roles || [];
  const isSuperAdmin = roles.includes(ROLES.SUPER_ADMIN);

  if (route.access === 'platform') {
    return isSuperAdmin ? null : { code: 'FORBIDDEN', message: 'Hanya Super Admin.' };
  }
  if (route.access === 'tenant') {
    if (!tenant) return { code: 'TENANT_NOT_FOUND' };
    if (['suspended', 'terminated'].includes(tenant.status)) return { code: 'TENANT_SUSPENDED' };
    if (isSuperAdmin || auth.tid !== tenant.tenant_id) return { code: 'TENANT_MISMATCH' };
    return null;
  }
  if (route.access === 'any') {
    if (tenant && auth.tid && auth.tid !== tenant.tenant_id) return { code: 'TENANT_MISMATCH' };
    return null;
  }
  return { code: 'FORBIDDEN' };
}

/** Ambil slug tenant dari host, mis. "bimbelku.arkela.id" -> "bimbelku". */
function slugFromHost(host, baseDomain) {
  const h = String(host || '').split(':')[0].toLowerCase();
  if (!h.endsWith(`.${baseDomain}`)) return null;
  const sub = h.slice(0, -(baseDomain.length + 1));
  if (!sub || sub.includes('.') || ['admin', 'api', 'www', 'app'].includes(sub)) return null;
  return sub;
}

module.exports = { authorizeRequest, slugFromHost };
