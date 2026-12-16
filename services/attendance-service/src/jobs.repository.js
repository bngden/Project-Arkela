'use strict';

async function listTenantIdsForAutoCheckout(client, at) {
  const { rows } = await client.query(
    `SELECT DISTINCT s.tenant_id FROM session_runs s
      WHERE s.status = 'ongoing' AND s.checked_out_at IS NULL AND s.ends_at <= $1::timestamptz - INTERVAL '2 hours'
        AND NOT EXISTS (SELECT 1 FROM attendances a WHERE a.session_id = s.session_id AND a.type = 'check_out')`, [at],
  );
  return rows.map((row) => row.tenant_id);
}

async function lockDueAutoCheckouts(client, at) {
  const { rows } = await client.query(
    `SELECT s.session_id, s.tenant_id, s.contract_id, s.tutor_id, s.starts_at, s.ends_at, s.checked_in_at
       FROM session_runs s
      WHERE s.status = 'ongoing' AND s.checked_out_at IS NULL AND s.ends_at <= $1::timestamptz - INTERVAL '2 hours'
        AND NOT EXISTS (SELECT 1 FROM attendances a WHERE a.session_id = s.session_id AND a.type = 'check_out')
      ORDER BY s.ends_at, s.session_id FOR UPDATE OF s SKIP LOCKED`, [at],
  );
  return rows;
}

async function markAutoCheckedOut(client, sessionId, checkedOutAt, durationMin) {
  const { rows } = await client.query(
    `UPDATE session_runs SET status = 'done', checked_out_at = $2, actual_duration_min = $3
      WHERE session_id = $1 AND status = 'ongoing' AND checked_out_at IS NULL RETURNING session_id`,
    [sessionId, checkedOutAt, durationMin],
  );
  return rows[0] || null;
}

async function insertAutoCheckoutAttendance(client, { id, tenantId, sessionId, checkedOutAt }) {
  const { rows } = await client.query(
    `INSERT INTO attendances
       (id, tenant_id, session_id, type, device_time, server_time, anomaly_flags, reason, device_info)
     VALUES ($1,$2,$3,'check_out',$4,$4,'{}',$5,$6::jsonb)
     ON CONFLICT (session_id, type) DO NOTHING RETURNING id`,
    [id, tenantId, sessionId, checkedOutAt, 'AUTO_CHECKOUT setelah batas 2 jam dari waktu akhir jadwal.', JSON.stringify({ source: 'system' })],
  );
  return rows[0] || null;
}

async function listTenantIdsWithPendingEvaluations(client, at) {
  const { rows } = await client.query(
    `SELECT DISTINCT s.tenant_id FROM session_runs s
      WHERE s.status = 'done' AND s.checked_out_at <= $1::timestamptz - INTERVAL '24 hours'
        AND NOT EXISTS (SELECT 1 FROM session_reports r WHERE r.session_id = s.session_id)`, [at],
  );
  return rows.map((row) => row.tenant_id);
}

async function listPendingEvaluations(client, at) {
  const { rows } = await client.query(
    `SELECT s.session_id, s.branch_id, s.tutor_id, s.checked_out_at
       FROM session_runs s
      WHERE s.status = 'done' AND s.checked_out_at <= $1::timestamptz - INTERVAL '24 hours'
        AND NOT EXISTS (SELECT 1 FROM session_reports r WHERE r.session_id = s.session_id)
      ORDER BY s.checked_out_at, s.session_id`, [at],
  );
  return rows;
}

async function listTenantIdsWithUnreviewedAnomalies(client, at) {
  const { rows } = await client.query(
    `SELECT DISTINCT s.tenant_id FROM session_runs s
       JOIN attendances a ON a.session_id = s.session_id
      WHERE cardinality(a.anomaly_flags) > 0 AND a.server_time <= $1::timestamptz - INTERVAL '72 hours'
        AND NOT EXISTS (SELECT 1 FROM anomaly_reviews r WHERE r.session_id = s.session_id)`, [at],
  );
  return rows.map((row) => row.tenant_id);
}

async function listUnreviewedAnomalies(client, at) {
  const { rows } = await client.query(
    `SELECT s.session_id, s.branch_id, s.tutor_id, MIN(a.server_time) AS first_anomaly_at,
            array_agg(DISTINCT flag) AS anomaly_flags
       FROM session_runs s JOIN attendances a ON a.session_id = s.session_id
       CROSS JOIN LATERAL unnest(a.anomaly_flags) AS flag
      WHERE cardinality(a.anomaly_flags) > 0 AND a.server_time <= $1::timestamptz - INTERVAL '72 hours'
        AND NOT EXISTS (SELECT 1 FROM anomaly_reviews r WHERE r.session_id = s.session_id)
      GROUP BY s.session_id, s.branch_id, s.tutor_id ORDER BY first_anomaly_at, s.session_id`, [at],
  );
  return rows;
}

async function tryJobLock(client, tenantId, jobName) {
  const { rows } = await client.query(
    'SELECT pg_try_advisory_xact_lock(hashtext($1), hashtext($2)) AS acquired', [`attendance-job:${tenantId}`, jobName],
  );
  return Boolean(rows[0]?.acquired);
}

module.exports = {
  listTenantIdsForAutoCheckout, lockDueAutoCheckouts, markAutoCheckedOut, insertAutoCheckoutAttendance,
  listTenantIdsWithPendingEvaluations, listPendingEvaluations,
  listTenantIdsWithUnreviewedAnomalies, listUnreviewedAnomalies, tryJobLock,
};
