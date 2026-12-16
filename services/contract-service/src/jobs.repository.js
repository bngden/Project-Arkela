'use strict';

async function listLeadTenantIds(client) {
  const { rows } = await client.query(
    'SELECT DISTINCT tenant_id FROM leads WHERE tenant_id IS NOT NULL ORDER BY tenant_id',
  );
  return rows.map((row) => row.tenant_id);
}

async function listFollowupCandidates(client, threshold) {
  const { rows } = await client.query(
    `SELECT l.id, l.tenant_id, l.parent_name, l.status, l.last_status_changed_at
       FROM leads l
      WHERE l.status NOT IN ('converted', 'lost')
        AND l.last_status_changed_at <= $1
        AND NOT EXISTS (
          SELECT 1 FROM lead_activities a
           WHERE a.lead_id = l.id AND a.type = 'note'
             AND a.note LIKE '[CRM-18] Pengingat follow up%'
             AND a.created_at >= l.last_status_changed_at
        )
      ORDER BY l.last_status_changed_at, l.id
      FOR UPDATE OF l SKIP LOCKED`,
    [threshold],
  );
  return rows;
}

async function recordFollowupReminder(client, { id, leadId, tenantId, note }) {
  await client.query(
    `INSERT INTO lead_activities (id, tenant_id, lead_id, type, note, created_by)
     VALUES ($1, $2, $3, 'note', $4, NULL)`,
    [id, tenantId, leadId, note],
  );
}

async function listContractTenantIds(client) {
  const { rows } = await client.query(
    'SELECT DISTINCT tenant_id FROM contracts WHERE tenant_id IS NOT NULL ORDER BY tenant_id',
  );
  return rows.map((row) => row.tenant_id);
}

async function listCompletionCandidates(client, today, quotaCutoff) {
  const { rows } = await client.query(
    `SELECT c.*, quota_pause.changed_at AS quota_exhausted_at
       FROM contracts c
       LEFT JOIN LATERAL (
         SELECT h.changed_at
           FROM contract_status_histories h
          WHERE h.contract_id = c.id AND h.to_status = 'paused'
            AND h.reason LIKE 'Kuota habis dan invoice perpanjangan belum lunas%'
          ORDER BY h.changed_at DESC, h.id DESC
          LIMIT 1
       ) quota_pause ON true
      WHERE (c.status = 'active' AND c.end_date IS NOT NULL AND c.end_date < $1::date)
         OR (c.status = 'paused' AND quota_pause.changed_at <= $2)
      ORDER BY c.end_date NULLS LAST, c.id
      FOR UPDATE OF c SKIP LOCKED`,
    [today, quotaCutoff],
  );
  return rows;
}

async function markContractCompleted(client, id) {
  const { rows } = await client.query(
    `UPDATE contracts SET status = 'completed', updated_at = now()
      WHERE id = $1 RETURNING *`, [id],
  );
  return rows[0] || null;
}

module.exports = {
  listLeadTenantIds, listFollowupCandidates, recordFollowupReminder,
  listContractTenantIds, listCompletionCandidates, markContractCompleted,
};
