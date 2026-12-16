'use strict';

/** SQL parametrik untuk proyeksi event Scheduling Service. */
async function upsertContractSnapshot(client, tenantId, data) {
  const point = data.reference_point;
  const { rows } = await client.query(
    `INSERT INTO contract_snapshots
       (contract_id, tenant_id, branch_id, family_id, tutor_id, mode, room_id, meeting_url, package_id,
        reference_point, session_duration_min, quota_total, student_ids, status, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,
        CASE WHEN $10::double precision IS NULL OR $11::double precision IS NULL THEN NULL
             ELSE ST_SetSRID(ST_MakePoint($11::double precision, $10::double precision),4326)::geography END,
        $12,$13,$14,$15,now())
     ON CONFLICT (contract_id) DO UPDATE SET
        tenant_id = EXCLUDED.tenant_id, branch_id = EXCLUDED.branch_id, family_id = EXCLUDED.family_id,
        tutor_id = EXCLUDED.tutor_id, mode = EXCLUDED.mode, room_id = EXCLUDED.room_id,
        meeting_url = EXCLUDED.meeting_url, package_id = EXCLUDED.package_id,
        reference_point = EXCLUDED.reference_point,
        session_duration_min = EXCLUDED.session_duration_min, quota_total = EXCLUDED.quota_total,
        student_ids = EXCLUDED.student_ids, status = EXCLUDED.status, updated_at = now()
     RETURNING *`,
    [data.contract_id, tenantId, data.branch_id, data.family_id, data.tutor_id, data.mode,
      data.room_id, data.meeting_url, data.package_id, point && point.lat, point && point.lng,
      data.session_duration_min, data.quota_total, data.student_ids, data.status],
  );
  return rows[0];
}

async function updateContractSnapshot(client, contractId, changes) {
  const columns = {
    branch_id: 'branch_id', family_id: 'family_id', tutor_id: 'tutor_id', mode: 'mode',
    room_id: 'room_id', meeting_url: 'meeting_url', session_duration_min: 'session_duration_min',
    quota_total: 'quota_total', student_ids: 'student_ids', status: 'status',
  };
  const entries = Object.entries(changes).filter(([key]) => columns[key]);
  if (!entries.length) return null;
  const sets = entries.map(([key], index) => `${columns[key]} = $${index + 2}`).concat('updated_at = now()');
  const values = [contractId, ...entries.map(([, value]) => value)];
  const { rows } = await client.query(
    `UPDATE contract_snapshots SET ${sets.join(', ')} WHERE contract_id = $1 RETURNING *`, values,
  );
  return rows[0] || null;
}

async function updateScheduledTutor(client, contractId, tutorId, effectiveFrom) {
  const { rows } = await client.query(
    `UPDATE sessions SET tutor_id = $2, updated_at = now()
      WHERE contract_id = $1 AND status = 'scheduled' AND starts_at >= $3::timestamptz
        AND tutor_id IS DISTINCT FROM $2
      RETURNING id, branch_id, starts_at, tutor_id`, [contractId, tutorId, effectiveFrom],
  );
  return rows;
}

async function listFutureContractSessions(client, contractId, statuses = ['scheduled', 'on_hold']) {
  const { rows } = await client.query(
    `SELECT id, tenant_id, branch_id, contract_id, tutor_id, starts_at, ends_at, status
       FROM sessions WHERE contract_id = $1 AND status = ANY($2::text[]) AND starts_at >= now()
       ORDER BY starts_at, id FOR UPDATE`, [contractId, statuses],
  );
  return rows;
}

async function listContractSessions(client, contractId) {
  const { rows } = await client.query(
    'SELECT id, starts_at, ends_at, status FROM sessions WHERE contract_id = $1 ORDER BY starts_at, id', [contractId],
  );
  return rows;
}

async function insertSchedulePattern(client, values) {
  const { rows } = await client.query(
    `INSERT INTO schedule_patterns
       (id, tenant_id, contract_id, weekday, start_time, end_time, schedule_type, valid_from)
     VALUES ($1,$2,$3,$4,$5,$6,'fixed',$7) RETURNING *`,
    [values.id, values.tenant_id, values.contract_id, values.weekday, values.start_time, values.end_time, values.valid_from],
  );
  return rows[0];
}

async function listActivePatterns(client, contractId) {
  const { rows } = await client.query(
    `SELECT * FROM schedule_patterns WHERE contract_id = $1 AND status = 'active'
      ORDER BY weekday, start_time, id`, [contractId],
  );
  return rows;
}

async function insertSession(client, values) {
  const point = values.reference_point;
  const { rows } = await client.query(
    `INSERT INTO sessions
       (id, tenant_id, branch_id, contract_id, schedule_pattern_id, tutor_id, room_id, mode,
        starts_at, ends_at, reference_point, meeting_url)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
        CASE WHEN $11::double precision IS NULL OR $12::double precision IS NULL THEN NULL
             ELSE ST_SetSRID(ST_MakePoint($12::double precision, $11::double precision),4326)::geography END,
        $13) RETURNING *`,
    [values.id, values.tenant_id, values.branch_id, values.contract_id, values.schedule_pattern_id,
      values.tutor_id, values.room_id, values.mode, values.starts_at, values.ends_at,
      point && point.lat, point && point.lng, values.meeting_url],
  );
  return rows[0];
}

async function insertSessionStudents(client, tenantId, sessionId, studentIds) {
  if (!studentIds.length) return;
  await client.query(
    `INSERT INTO session_students (session_id, student_id, tenant_id)
     SELECT $1, student_id, $2 FROM unnest($3::uuid[]) AS student_id ON CONFLICT DO NOTHING`,
    [sessionId, tenantId, studentIds],
  );
}

async function getSession(client, sessionId, { forUpdate = false } = {}) {
  const { rows } = await client.query(
    `SELECT id, tenant_id, contract_id, tutor_id, status, starts_at FROM sessions WHERE id = $1${forUpdate ? ' FOR UPDATE' : ''}`,
    [sessionId],
  );
  return rows[0] || null;
}

async function updateSessionStatus(client, sessionId, status, { reportedAt = null, reason = null } = {}) {
  const { rows } = await client.query(
    `UPDATE sessions SET status = $2,
        reported_at = COALESCE($3::timestamptz, reported_at),
        cancel_reason = CASE WHEN $2 = 'cancelled' THEN $4 ELSE cancel_reason END,
        updated_at = now()
      WHERE id = $1 AND status IS DISTINCT FROM $2 RETURNING *`,
    [sessionId, status, reportedAt, reason],
  );
  return rows[0] || null;
}

async function insertStatusHistory(client, values) {
  const { rows } = await client.query(
    `INSERT INTO session_status_histories
       (id, tenant_id, session_id, from_status, to_status, reason, changed_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [values.id, values.tenant_id, values.session_id, values.from_status, values.to_status, values.reason, values.changed_by],
  );
  return rows[0];
}

async function listOpenJobOrders(client, contractId) {
  const { rows } = await client.query(
    `SELECT id, status FROM job_orders WHERE contract_id = $1 AND status = 'open' FOR UPDATE`, [contractId],
  );
  return rows;
}

async function cancelJobOrder(client, jobOrderId) {
  const { rows } = await client.query(
    `UPDATE job_orders SET status = 'cancelled' WHERE id = $1 AND status = 'open' RETURNING id`, [jobOrderId],
  );
  return rows[0] || null;
}

async function withdrawSubmittedApplications(client, tutorId) {
  const { rows } = await client.query(
    `UPDATE job_applications SET status = 'withdrawn'
      WHERE tutor_id = $1 AND status = 'submitted' RETURNING id`, [tutorId],
  );
  return rows;
}

async function listUpcomingTutorSessions(client, tutorId) {
  const { rows } = await client.query(
    `SELECT id, contract_id, branch_id, starts_at, status FROM sessions
      WHERE tutor_id = $1 AND status = ANY($2::text[]) AND starts_at >= now()
      ORDER BY starts_at, id`, [tutorId, ['scheduled', 'on_hold']],
  );
  return rows;
}

async function getNextStudentSession(client, contractId, studentId) {
  const { rows } = await client.query(
    `SELECT s.id, s.tenant_id, s.contract_id, s.status, s.starts_at
       FROM sessions s JOIN session_students ss ON ss.session_id = s.id
      WHERE s.contract_id = $1 AND ss.student_id = $2 AND s.status = 'scheduled' AND s.starts_at >= now()
      ORDER BY s.starts_at, s.id LIMIT 1 FOR UPDATE OF s`, [contractId, studentId],
  );
  return rows[0] || null;
}

async function getContractSnapshot(client, contractId, { forUpdate = false } = {}) {
  const { rows } = await client.query(
    `SELECT c.contract_id, c.tenant_id, c.branch_id, c.family_id, c.tutor_id, c.mode, c.room_id,
            c.meeting_url, CASE WHEN c.reference_point IS NULL THEN NULL
              ELSE jsonb_build_object('lat', ST_Y(c.reference_point::geometry), 'lng', ST_X(c.reference_point::geometry))
            END AS reference_point, c.session_duration_min, c.quota_total, c.student_ids, c.status, c.updated_at
       FROM contract_snapshots c WHERE c.contract_id = $1${forUpdate ? ' FOR UPDATE OF c' : ''}`, [contractId],
  );
  return rows[0] || null;
}

async function getLatestSessionLocalDate(client, contractId, timezone) {
  const { rows } = await client.query(
    `SELECT to_char(MAX(starts_at AT TIME ZONE $2), 'YYYY-MM-DD') AS local_date
       FROM sessions WHERE contract_id = $1`, [contractId, timezone],
  );
  return rows[0] && rows[0].local_date;
}

module.exports = {
  upsertContractSnapshot, updateContractSnapshot, updateScheduledTutor,
  listFutureContractSessions, listContractSessions, insertSchedulePattern, listActivePatterns,
  insertSession, insertSessionStudents, getSession, updateSessionStatus, insertStatusHistory,
  listOpenJobOrders, cancelJobOrder, withdrawSubmittedApplications, listUpcomingTutorSessions,
  getNextStudentSession, getContractSnapshot, getLatestSessionLocalDate,
};
