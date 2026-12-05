'use strict';

const { SERVICES } = require('@arkela/contracts');
const { AppError } = require('../errors');

/**
 * KLIEN HTTP INTERNAL (service-to-service). Satu-satunya cara memanggil service lain.
 * - Menambahkan token layanan (client credentials dari Identity) secara otomatis.
 * - Meneruskan X-Request-Id dan X-Tenant-Id.
 * - Timeout 3 detik, retry 2x untuk GET (atau bila idempotencyKey diberikan),
 *   circuit breaker sederhana (terbuka 30 detik setelah 5 kegagalan berturut-turut).
 *
 *   const sesi = await internal.get('scheduling', `/internal/sessions/${id}`, { tenantId, requestId });
 */
function createInternalClient({ config, logger, fetchImpl = fetch, timeoutMs = 3000 }) {
  let token = null;
  let tokenExp = 0;
  const breakers = new Map();

  async function serviceToken() {
    if (token && Date.now() < tokenExp - 30_000) return token;
    const res = await fetchImpl(config.serviceAuth.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ grant_type: 'client_credentials', client_id: config.serviceAuth.clientId, client_secret: config.serviceAuth.clientSecret }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new AppError('SERVICE_UNAVAILABLE', 'Gagal memperoleh token layanan.');
    const body = await res.json();
    token = body.access_token;
    tokenExp = Date.now() + body.expires_in * 1000;
    return token;
  }

  function breaker(target) {
    if (!breakers.has(target)) breakers.set(target, { failures: 0, openUntil: 0 });
    return breakers.get(target);
  }

  async function request(target, { method = 'GET', path, body, tenantId, requestId, idempotencyKey, retries } = {}) {
    if (!SERVICES[target]) throw new Error(`Service tujuan tidak dikenal: ${target}`);
    const b = breaker(target);
    if (Date.now() < b.openUntil) throw new AppError('SERVICE_UNAVAILABLE', `Circuit breaker ${target} terbuka.`);
    const canRetry = method === 'GET' || Boolean(idempotencyKey);
    const maxRetry = retries ?? (canRetry ? 2 : 0);
    const url = `${config.serviceUrls[target]}${path}`;

    for (let attempt = 0; ; attempt += 1) {
      try {
        const headers = { Authorization: `Bearer ${await serviceToken()}`, Accept: 'application/json' };
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        if (tenantId) headers['X-Tenant-Id'] = tenantId;
        if (requestId) headers['X-Request-Id'] = requestId;
        if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
        const res = await fetchImpl(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
        const text = await res.text();
        const json = text ? JSON.parse(text) : null;
        if (res.status >= 500) throw Object.assign(new Error(`upstream ${res.status}`), { upstream: json, status: res.status });
        b.failures = 0;
        if (!res.ok) {
          const e = (json && json.error) || {};
          throw new AppError(e.code || 'BAD_REQUEST', e.message, { upstream: target, ...(e.details || {}) }, res.status);
        }
        return json;
      } catch (err) {
        if (err instanceof AppError) throw err;
        if (attempt < maxRetry) {
          await new Promise((r) => setTimeout(r, 200 * 4 ** attempt));
          continue;
        }
        b.failures += 1;
        if (b.failures >= 5) b.openUntil = Date.now() + 30_000;
        logger.warn({ err, target, path }, 'panggilan internal gagal');
        if (err.name === 'TimeoutError') throw new AppError('UPSTREAM_TIMEOUT', `${target} tidak merespons.`);
        throw new AppError('SERVICE_UNAVAILABLE', `${target} tidak tersedia.`);
      }
    }
  }

  return {
    request,
    get: (target, path, opts = {}) => request(target, { ...opts, method: 'GET', path }),
    post: (target, path, body, opts = {}) => request(target, { ...opts, method: 'POST', path, body }),
    patch: (target, path, body, opts = {}) => request(target, { ...opts, method: 'PATCH', path, body }),
  };
}

module.exports = { createInternalClient };
