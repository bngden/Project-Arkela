'use strict';

const { EVENTS } = require('@arkela/contracts');
const { createRevoker } = require('../revocation');

/**
 * Handler event yang DILANGGANI Identity & Access Service.
 * Daftar event berasal dari SUBSCRIPTIONS.identity di @arkela/contracts (jangan menambah event di sini tanpa mengubah kontrak).
 * Signature handler: async (event, { client, logger }) => {}
 *   - `client` sudah berada dalam transaksi dengan konteks tenant event.
 *   - Idempotensi sudah dijamin (tabel processed_events); jangan cek ulang event_id.
 * Tabel identity tidak ber-RLS, jadi setiap kueri memfilter tenant_id secara eksplisit.
 * Spesifikasi: task/02-identity-service/03-events.md
 *
 * Penulisan Redis dilakukan di dalam transaksi konsumer (tidak ada hook pasca-commit) dengan mode strict:
 * bila Redis gagal, handler melempar galat -> transaksi dibatalkan dan event dicoba ulang oleh broker.
 */
const REVOKING_TENANT_STATUSES = ['suspended', 'terminated'];
const REVOKING_TUTOR_STATUSES = ['blocked', 'archived'];

function buildHandlers(deps) {
  const revoker = createRevoker({ config: deps.config, logger: deps.logger, redis: deps.redis });

  return {
    // IDN-17 — Bila status menjadi suspended/terminated: naikkan token_version semua user tenant (Redis) agar sesi berhenti; bila kembali active tidak perlu tindakan.
    [EVENTS.TENANT_STATUS_CHANGED]: async (event, { client, logger }) => {
      if (!REVOKING_TENANT_STATUSES.includes(event.data.to)) return;
      const { rows } = await client.query(
        'UPDATE users SET token_version = token_version + 1, updated_at = now() WHERE tenant_id = $1 RETURNING id, token_version',
        [event.data.tenant_id],
      );
      await revoker.publish(rows.map((r) => ({ userId: r.id, tokenVersion: r.token_version })), { strict: true });
      logger.info({ tenant_id: event.data.tenant_id, users: rows.length, to: event.data.to }, 'token pengguna tenant dicabut');
    },

    // IDN-18 — Bila tentor menjadi blocked/archived: nonaktifkan user terkait, cabut refresh token, naikkan token_version.
    [EVENTS.TUTOR_STATUS_CHANGED]: async (event, { client, logger }) => {
      const { user_id: userId, to } = event.data;
      if (!REVOKING_TUTOR_STATUSES.includes(to) || !userId) return;
      const { rows } = await client.query(
        `UPDATE users SET status = 'deactivated', token_version = token_version + 1, updated_at = now()
          WHERE id = $1 AND tenant_id = $2
          RETURNING id, token_version`,
        [userId, event.tenant_id],
      );
      if (!rows.length) {
        logger.warn({ user_id: userId, tenant_id: event.tenant_id }, 'pengguna tentor tidak ditemukan di tenant ini; dilewati');
        return;
      }
      await client.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
      await revoker.publish([{ userId, tokenVersion: rows[0].token_version }], { strict: true });
      logger.info({ user_id: userId, to }, 'akun tentor dinonaktifkan');
    },
  };
}

module.exports = { buildHandlers };
