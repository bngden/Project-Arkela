'use strict';

const { slugFromHost } = require('./policy');

/**
 * Resolusi tenant dari host (SRS Bab 3.3 butir 4) dengan cache memori 60 detik.
 * Mode development: header X-Tenant-Slug boleh dipakai (mis. saat memanggil localhost:8080).
 * Hasil: { tenant_id, slug, status, timezone } atau null.
 */
function createTenantResolver({ config, internal, logger, ttlMs = 60_000 }) {
  const cache = new Map();

  return async function resolveTenant(req) {
    const devSlug = !config.isProduction ? req.get('X-Tenant-Slug') : null;
    const host = req.hostname;
    const slug = devSlug || slugFromHost(host, config.baseDomain);
    const isPlatformHost = host === `admin.${config.baseDomain}`;
    if (!slug && (isPlatformHost || host === 'localhost' || host === '127.0.0.1')) return null;

    const cacheKey = slug ? `slug:${slug}` : `host:${host}`;
    const hit = cache.get(cacheKey);
    if (hit && hit.exp > Date.now()) return hit.value;

    const query = slug ? `slug=${encodeURIComponent(slug)}` : `host=${encodeURIComponent(host)}`;
    let value = null;
    try {
      value = await internal.get('tenant', `/internal/tenants/resolve?${query}`, { requestId: req.id });
    } catch (err) {
      if (err.code !== 'NOT_FOUND' && err.code !== 'TENANT_NOT_FOUND') {
        logger.warn({ err: err.message, host }, 'resolusi tenant gagal');
        throw err;
      }
    }
    cache.set(cacheKey, { value, exp: Date.now() + ttlMs });
    return value;
  };
}

module.exports = { createTenantResolver };
