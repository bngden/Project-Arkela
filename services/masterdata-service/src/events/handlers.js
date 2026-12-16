'use strict';

const { EVENTS } = require('@arkela/contracts');
const { uuidv7 } = require('@arkela/common');
const { DEFAULT_LEVELS, DEFAULT_SUBJECTS } = require('./default-master');

/**
 * Handler event yang DILANGGANI User & Master Data Service.
 * Signature handler: async (event, { client, logger }) => {}
 *   - `client` sudah berada dalam transaksi dengan konteks tenant event (RLS aktif).
 *   - Idempotensi sudah dijamin (tabel processed_events); jangan cek ulang event_id.
 * Spesifikasi: task/04-masterdata-service/03-events.md
 */
function buildHandlers(deps) { // eslint-disable-line no-unused-vars
  return {
    // MDS-30 — Salin master global (jenjang & mapel default) ke tenant baru. Idempoten: lewati bila tenant sudah punya levels.
    [EVENTS.TENANT_CREATED]: async (event, { client, logger }) => {
      const tenantId = event.data.tenant_id;
      const { rows } = await client.query('SELECT 1 FROM levels WHERE tenant_id = $1 LIMIT 1', [tenantId]);
      if (rows.length) {
        logger.info({ tenant_id: tenantId }, 'tenant sudah punya jenjang; salin master dilewati');
        return;
      }
      for (const l of DEFAULT_LEVELS) {
        await client.query(
          'INSERT INTO levels (id, tenant_id, code, name, sort_order) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (tenant_id, code) DO NOTHING',
          [uuidv7(), tenantId, l.code, l.name, l.sort_order],
        );
      }
      for (const s of DEFAULT_SUBJECTS) {
        await client.query(
          'INSERT INTO subjects (id, tenant_id, code, name) VALUES ($1, $2, $3, $4) ON CONFLICT (tenant_id, code) DO NOTHING',
          [uuidv7(), tenantId, s.code, s.name],
        );
      }
      logger.info({ tenant_id: tenantId, levels: DEFAULT_LEVELS.length, subjects: DEFAULT_SUBJECTS.length }, 'master default disalin');
    },
  };
}

module.exports = { buildHandlers };
