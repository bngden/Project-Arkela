'use strict';

const { getRedis, REDIS_KEYS } = require('@arkela/common');

/**
 * Pencabutan token seketika: versi token terbaru ditulis ke Redis (tv:<user_id>) yang dibaca gateway
 * (gateway menolak token bila nilai Redis > klaim tv).
 * Panggil SETELAH transaksi DB commit, agar nilai Redis tidak pernah mendahului users.token_version
 * (bila mendahului, token baru hasil login akan ikut tertolak). Kegagalan Redis tidak membatalkan
 * perubahan data: kolom users.token_version tetap sumber kebenaran dan hanya dicatat di log.
 * Nilai tidak pernah diturunkan.
 */
function createRevoker({ config, logger, redis }) {
  const client = () => redis || getRedis(config.redisUrl);

  async function publish(userVersions, { strict = false } = {}) {
    try {
      const r = client();
      for (const { userId, tokenVersion } of userVersions) {
        const key = REDIS_KEYS.tokenVersion(userId);
        const current = await r.get(key);
        if (current && Number(current) >= Number(tokenVersion)) continue;
        await r.set(key, String(tokenVersion));
      }
    } catch (err) {
      if (logger) logger.error({ err }, 'gagal menulis token_version ke Redis');
      // Konsumer event memakai strict agar event dicoba ulang (backoff broker) sampai Redis pulih.
      if (strict) throw err;
    }
  }

  return { publish };
}

module.exports = { createRevoker };
