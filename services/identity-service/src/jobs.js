'use strict';

/**
 * Job terjadwal Identity & Access Service. Job dengan run notImplementedJob tidak dijalankan.
 * Gunakan ctx.db.withSystem() untuk iterasi lintas tenant.
 */

/** IDN-19 Hapus token kedaluwarsa. Kunci SQL tetap (tanpa input) sehingga aman dijalankan berulang. */
async function purgeExpiredTokens({ db, logger }) {
  return db.withSystem(async (client) => {
    const otp = await client.query("DELETE FROM otp_codes WHERE expires_at < now() - interval '7 days'");
    const magic = await client.query("DELETE FROM magic_link_tokens WHERE expires_at < now() - interval '7 days'");
    const refresh = await client.query("DELETE FROM refresh_tokens WHERE expires_at < now() - interval '30 days'");
    const summary = { otp_codes: otp.rowCount, magic_link_tokens: magic.rowCount, refresh_tokens: refresh.rowCount };
    if (summary.otp_codes || summary.magic_link_tokens || summary.refresh_tokens) logger.info(summary, 'token kedaluwarsa dihapus');
    return summary;
  });
}

function buildJobs(deps) { // eslint-disable-line no-unused-vars
  return [
    // IDN-19 — Hapus otp_codes & magic_link_tokens kedaluwarsa > 7 hari, refresh_tokens kedaluwarsa > 30 hari.
    { name: 'purge-expired-tokens', everyMs: 3600000, taskId: 'IDN-19', run: (ctx) => purgeExpiredTokens(ctx) },
  ];
}

module.exports = { buildJobs, purgeExpiredTokens };
