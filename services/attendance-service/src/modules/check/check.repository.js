'use strict';


/**
 * Akses data modul "check" — Attendance & Session Service.
 * Hanya SQL berparameter ($1, $2, ...) terhadap tabel milik service ini (lihat migrations/).
 * Setiap fungsi menerima `client` sebagai argumen pertama. Tanpa logika bisnis.
 */
async function measureDistance(client, { lat, lng, referencePoint }) {
  if (!referencePoint) return null;
  const { rows } = await client.query(
    `SELECT ST_Distance(
       ST_SetSRID(ST_MakePoint($1::double precision, $2::double precision), 4326)::geography,
       ST_SetSRID(ST_MakePoint($3::double precision, $4::double precision), 4326)::geography
     ) AS distance_m`,
    [lng, lat, referencePoint.lng, referencePoint.lat],
  );
  return Number(rows[0].distance_m);
}

async function insertSessionRun(client, tenantId, session) {
  const { rows } = await client.query(
    `INSERT INTO session_runs
       (session_id, tenant_id, contract_id, branch_id, tutor_id, mode, starts_at, ends_at, is_substitution, student_ids, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::uuid[],'ongoing')
     RETURNING *`,
    [session.id, tenantId, session.contract_id, session.branch_id, session.tutor_id, session.mode,
      session.starts_at, session.ends_at, Boolean(session.is_substitution), session.student_ids || []],
  );
  return rows[0];
}

async function getSessionRun(client, sessionId, { forUpdate = false } = {}) {
  const { rows } = await client.query(
    `SELECT * FROM session_runs WHERE session_id = $1${forUpdate ? ' FOR UPDATE' : ''}`, [sessionId],
  );
  return rows[0] || null;
}

async function insertAttendance(client, { id, tenantId, sessionId, type, body, selfieKey = null, distance = null, flags = [] }) {
  const { rows } = await client.query(
    `INSERT INTO attendances
       (id, tenant_id, session_id, type, lat, lng, location, accuracy_m, distance_m, device_time,
        selfie_key, anomaly_flags, reason, device_info)
     VALUES ($1,$2,$3,$4,$5,$6,
       ST_SetSRID(ST_MakePoint($6::double precision, $5::double precision), 4326)::geography,
       $7,$8,$9,$10,$11::text[],$12,$13::jsonb)
     RETURNING id, server_time, distance_m, anomaly_flags`,
    [id, tenantId, sessionId, type, body.lat, body.lng, body.accuracy_m, distance,
      body.device_time, selfieKey, flags, body.reason || null, JSON.stringify(body.device_info || {})],
  );
  return rows[0];
}

async function updateCheckedOut(client, sessionId, checkedOutAt, durationMin) {
  const { rows } = await client.query(
    `UPDATE session_runs SET status = 'done', checked_out_at = $2, actual_duration_min = $3
      WHERE session_id = $1 RETURNING *`, [sessionId, checkedOutAt, durationMin],
  );
  return rows[0] || null;
}

async function updateCheckedIn(client, sessionId, checkedInAt) {
  const { rows } = await client.query(
    'UPDATE session_runs SET checked_in_at = $2 WHERE session_id = $1 RETURNING *', [sessionId, checkedInAt],
  );
  return rows[0] || null;
}

async function findAttendance(client, sessionId, type) {
  const { rows } = await client.query(
    'SELECT * FROM attendances WHERE session_id = $1 AND type = $2', [sessionId, type],
  );
  return rows[0] || null;
}

async function getReportContext(client, sessionId, { forUpdate = false } = {}) {
  const { rows } = await client.query(
    `SELECT r.*, s.tenant_id AS run_tenant_id, s.contract_id, s.branch_id, s.tutor_id, s.mode,
            s.is_substitution, s.starts_at, s.ends_at, s.actual_duration_min, s.status AS run_status,
            s.student_ids, s.checked_out_at
       FROM session_reports r JOIN session_runs s ON s.session_id = r.session_id
      WHERE r.session_id = $1${forUpdate ? ' FOR UPDATE OF r, s' : ''}`,
    [sessionId],
  );
  return rows[0] || null;
}

async function insertReport(client, { tenantId, sessionId, body, editableUntil }) {
  const { rows } = await client.query(
    `INSERT INTO session_reports (session_id, tenant_id, subject_id, topic_id, material_notes, photo_keys, editable_until)
     VALUES ($1,$2,$3,$4,$5,$6::text[],$7) RETURNING *`,
    [sessionId, tenantId, body.subject_id || null, body.topic_id || null, body.material_notes || null, body.photo_keys, editableUntil],
  );
  return rows[0];
}

async function updateReport(client, { sessionId, body }) {
  const { rows } = await client.query(
    `UPDATE session_reports SET subject_id = $2, topic_id = $3, material_notes = $4,
       photo_keys = $5::text[], updated_at = now() WHERE session_id = $1 RETURNING *`,
    [sessionId, body.subject_id || null, body.topic_id || null, body.material_notes || null, body.photo_keys],
  );
  return rows[0] || null;
}

async function replaceStudentEvaluations(client, { tenantId, sessionId, students, makeId }) {
  await client.query('DELETE FROM student_evaluations WHERE session_id = $1', [sessionId]);
  for (const student of students) {
    await client.query(
      `INSERT INTO student_evaluations
         (id, tenant_id, session_id, student_id, attendance, understanding_score, exercise_score, note_for_parent)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [makeId(), tenantId, sessionId, student.student_id, student.attendance,
        student.understanding_score ?? null, student.exercise_score ?? null, student.note_for_parent ?? null],
    );
  }
}

async function markReported(client, sessionId, reportedAt) {
  const { rows } = await client.query(
    `UPDATE session_runs SET status = 'reported', reported_at = $2 WHERE session_id = $1 RETURNING *`,
    [sessionId, reportedAt],
  );
  return rows[0] || null;
}

async function listEvaluations(client, sessionId) {
  const { rows } = await client.query(
    `SELECT student_id, attendance, understanding_score, note_for_parent
       FROM student_evaluations WHERE session_id = $1 ORDER BY student_id`, [sessionId],
  );
  return rows;
}

module.exports = {
  measureDistance, insertSessionRun, getSessionRun, insertAttendance, updateCheckedIn, updateCheckedOut, findAttendance,
  getReportContext, insertReport, updateReport, replaceStudentEvaluations, markReported, listEvaluations,
};
