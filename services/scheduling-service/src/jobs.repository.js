'use strict';

/** SQL parametrik untuk job scheduler. Fungsi ini menerima client transaksi. */
async function listTenantsWithExpiredOrders(client) {
  const { rows } = await client.query(
    `SELECT DISTINCT tenant_id FROM job_orders
      WHERE status = 'open' AND apply_deadline <= now() ORDER BY tenant_id`,
  );
  return rows.map((row) => row.tenant_id);
}

async function listExpiredOpenOrders(client) {
  const { rows } = await client.query(
    `SELECT id, status, apply_deadline FROM job_orders
      WHERE status = 'open' AND apply_deadline <= now()
      ORDER BY apply_deadline, id FOR UPDATE SKIP LOCKED`,
  );
  return rows;
}

async function expireJobOrder(client, id) {
  const { rows } = await client.query(
    `UPDATE job_orders SET status = 'expired'
      WHERE id = $1 AND status = 'open' AND apply_deadline <= now()
      RETURNING id`, [id],
  );
  return rows[0] || null;
}

async function listTenantsWithMonthlyCandidates(client) {
  const { rows } = await client.query(
    `SELECT DISTINCT tenant_id FROM contract_snapshots
      WHERE status = 'active' AND tutor_id IS NOT NULL
      ORDER BY tenant_id`,
  );
  return rows.map((row) => row.tenant_id);
}

async function listMonthlyCandidates(client) {
  const { rows } = await client.query(
    `SELECT contract_id, tenant_id, package_id FROM contract_snapshots
      WHERE status = 'active' AND tutor_id IS NOT NULL
      ORDER BY contract_id`,
  );
  return rows;
}

async function lockMonthlyContract(client, contractId) {
  const { rows } = await client.query(
    `SELECT c.contract_id, c.tenant_id, c.branch_id, c.family_id, c.tutor_id, c.mode,
            c.room_id, c.meeting_url, c.package_id,
            CASE WHEN c.reference_point IS NULL THEN NULL
              ELSE jsonb_build_object('lat', ST_Y(c.reference_point::geometry), 'lng', ST_X(c.reference_point::geometry))
            END AS reference_point,
            c.session_duration_min, c.quota_total, c.student_ids, c.status
       FROM contract_snapshots c WHERE c.contract_id = $1 FOR UPDATE OF c`, [contractId],
  );
  return rows[0] || null;
}

async function cacheContractPackage(client, contractId, packageId) {
  const { rows } = await client.query(
    `UPDATE contract_snapshots SET package_id = $2, updated_at = now()
      WHERE contract_id = $1 AND package_id IS NULL RETURNING package_id`, [contractId, packageId],
  );
  return rows[0] || null;
}

async function listSessionsInWindow(client, contractId, startsAt, endsAt) {
  const { rows } = await client.query(
    `SELECT s.id, s.branch_id, s.room_id, s.tutor_id, s.mode, s.starts_at, s.ends_at,
            CASE WHEN s.reference_point IS NULL THEN NULL
              ELSE jsonb_build_object('lat', ST_Y(s.reference_point::geometry), 'lng', ST_X(s.reference_point::geometry))
            END AS reference_point,
            COALESCE((SELECT array_agg(ss.student_id ORDER BY ss.student_id)
                        FROM session_students ss WHERE ss.session_id = s.id), '{}'::uuid[]) AS student_ids
       FROM sessions s
      WHERE s.contract_id = $1 AND s.starts_at >= $2 AND s.starts_at < $3
        AND s.status NOT IN ('cancelled', 'rescheduled')
      ORDER BY s.starts_at, s.id`, [contractId, startsAt, endsAt],
  );
  return rows;
}

module.exports = {
  listTenantsWithExpiredOrders, listExpiredOpenOrders, expireJobOrder,
  listTenantsWithMonthlyCandidates, listMonthlyCandidates, lockMonthlyContract, cacheContractPackage, listSessionsInWindow,
};
