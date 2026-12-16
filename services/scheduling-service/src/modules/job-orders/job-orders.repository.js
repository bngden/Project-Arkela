'use strict';

async function findByContract(client, contractId) {
  const { rows } = await client.query('SELECT * FROM job_orders WHERE contract_id = $1 LIMIT 1', [contractId]);
  return rows[0] || null;
}

async function nextNumber(client, tenantId) {
  const { rows } = await client.query(
    `INSERT INTO job_order_sequences (tenant_id, last_number) VALUES ($1, 2001)
     ON CONFLICT (tenant_id) DO UPDATE SET last_number = job_order_sequences.last_number + 1
     RETURNING last_number`, [tenantId],
  );
  return Number(rows[0].last_number);
}

async function insertJobOrder(client, values) {
  const { rows } = await client.query(
    `INSERT INTO job_orders
       (id, tenant_id, contract_id, branch_id, code, summary, subjects_text, level_text, mode, district,
        gender_requirement, subject_ids, level_id, fee_display, duration_min, schedule_preference,
        apply_deadline, eligible_tutor_ids, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::uuid[],$13,$14,$15,$16,$17,$18::uuid[],$19)
     RETURNING *`,
    [values.id, values.tenant_id, values.contract_id, values.branch_id, values.code, values.summary,
      values.subjects_text, values.level_text, values.mode, values.district, values.gender_requirement,
      values.subject_ids, values.level_id, values.fee_display, values.duration_min,
      values.schedule_preference, values.apply_deadline, values.eligible_tutor_ids, values.created_by],
  );
  return rows[0];
}

async function listJobOrders(client, { status, branchId, branchIds, cursorCreatedAt, cursorId, limit }) {
  const { rows } = await client.query(
    `SELECT j.*, COUNT(a.id)::int AS applicant_count
       FROM job_orders j
       LEFT JOIN job_applications a ON a.job_order_id = j.id AND a.status = 'submitted'
      WHERE ($1::text IS NULL OR j.status = $1)
        AND ($2::uuid IS NULL OR j.branch_id = $2)
        AND ($3::uuid[] IS NULL OR j.branch_id = ANY($3::uuid[]))
        AND ($4::timestamptz IS NULL OR (j.created_at, j.id) < ($4::timestamptz, $5::uuid))
      GROUP BY j.id
      ORDER BY j.created_at DESC, j.id DESC LIMIT $6`,
    [status || null, branchId || null, branchIds, cursorCreatedAt || null, cursorId || null, limit],
  );
  return rows;
}

async function findJobOrder(client, id) {
  const { rows } = await client.query('SELECT * FROM job_orders WHERE id = $1', [id]);
  return rows[0] || null;
}

async function listApplicants(client, jobOrderId) {
  const { rows } = await client.query(
    `SELECT a.id, a.job_order_id, a.tutor_id, a.note, a.proposed_time, a.status, a.created_at,
            CASE WHEN c.reference_point IS NULL THEN NULL
              ELSE jsonb_build_object('lat', ST_Y(c.reference_point::geometry), 'lng', ST_X(c.reference_point::geometry))
            END AS reference_point
       FROM job_applications a
       JOIN job_orders j ON j.id = a.job_order_id
       LEFT JOIN contract_snapshots c ON c.contract_id = j.contract_id
      WHERE a.job_order_id = $1 AND a.status = 'submitted'
        AND a.tutor_id = ANY(j.eligible_tutor_ids)
      ORDER BY a.created_at, a.id`, [jobOrderId],
  );
  return rows;
}

async function getTutorWorkloads(client, tutorIds, at = new Date()) {
  const { rows } = await client.query(
    `SELECT tutor_id, COUNT(*)::int AS workload
       FROM sessions
      WHERE tutor_id = ANY($1::uuid[]) AND status IN ('scheduled', 'on_hold', 'ongoing')
        AND starts_at >= $2::timestamptz AND starts_at < $2::timestamptz + INTERVAL '7 days'
      GROUP BY tutor_id`, [tutorIds, at],
  );
  return rows;
}

async function listOpenOrdersForTutor(client) {
  const { rows } = await client.query(
    `SELECT * FROM job_orders
      WHERE status = 'open' AND apply_deadline > now()
      ORDER BY created_at DESC, id DESC`,
  );
  return rows;
}

async function findJobOrderByCode(client, code) {
  const { rows } = await client.query('SELECT id, code, status FROM job_orders WHERE code = $1', [code]);
  return rows[0] || null;
}

async function lockJobOrder(client, id) {
  const { rows } = await client.query('SELECT * FROM job_orders WHERE id = $1 FOR UPDATE', [id]);
  return rows[0] || null;
}

async function findApplication(client, jobOrderId, tutorId) {
  const { rows } = await client.query(
    'SELECT * FROM job_applications WHERE job_order_id = $1 AND tutor_id = $2 FOR UPDATE',
    [jobOrderId, tutorId],
  );
  return rows[0] || null;
}

async function findApplicationById(client, jobOrderId, applicationId) {
  const { rows } = await client.query(
    'SELECT * FROM job_applications WHERE job_order_id = $1 AND id = $2 FOR UPDATE',
    [jobOrderId, applicationId],
  );
  return rows[0] || null;
}

async function insertApplication(client, { id, tenantId, jobOrderId, tutorId, note, proposedTime }) {
  const { rows } = await client.query(
    `INSERT INTO job_applications (id, tenant_id, job_order_id, tutor_id, note, proposed_time)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [id, tenantId, jobOrderId, tutorId, note || null, proposedTime || null],
  );
  return rows[0];
}

async function withdrawApplication(client, applicationId) {
  const { rows } = await client.query(
    `UPDATE job_applications SET status = 'withdrawn'
      WHERE id = $1 AND status = 'submitted' RETURNING *`, [applicationId],
  );
  return rows[0] || null;
}

async function fillJobOrder(client, jobOrderId, tutorId) {
  const { rows } = await client.query(
    `UPDATE job_orders SET status = 'filled', filled_tutor_id = $2
      WHERE id = $1 AND status = 'open' RETURNING *`, [jobOrderId, tutorId],
  );
  return rows[0] || null;
}

async function acceptApplication(client, applicationId) {
  const { rows } = await client.query(
    `UPDATE job_applications SET status = 'accepted'
      WHERE id = $1 AND status = 'submitted' RETURNING *`, [applicationId],
  );
  return rows[0] || null;
}

async function rejectOtherApplications(client, jobOrderId, tutorId) {
  const { rows } = await client.query(
    `UPDATE job_applications SET status = 'rejected'
      WHERE job_order_id = $1 AND tutor_id <> $2 AND status = 'submitted'
      RETURNING tutor_id`, [jobOrderId, tutorId],
  );
  return rows.map((row) => row.tutor_id);
}

module.exports = {
  findByContract, nextNumber, insertJobOrder, listJobOrders, findJobOrder, listApplicants, getTutorWorkloads,
  listOpenOrdersForTutor, findJobOrderByCode, lockJobOrder, findApplication, findApplicationById,
  insertApplication, withdrawApplication, fillJobOrder, acceptApplication, rejectOtherApplications,
};
