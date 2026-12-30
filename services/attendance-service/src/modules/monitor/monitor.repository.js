'use strict';


/**
 * Akses data modul "monitor" — Attendance & Session Service.
 * Hanya SQL berparameter ($1, $2, ...) terhadap tabel milik service ini (lihat migrations/).
 * Setiap fungsi menerima `client` sebagai argumen pertama. Tanpa logika bisnis.
 */
async function listMonitor(client, { date, timezone, branchId, branchIds, cursor, limit }) {
  const { rows } = await client.query(
    `SELECT s.session_id, s.contract_id, s.branch_id, s.tutor_id, s.mode, s.starts_at, s.ends_at,
            s.status, s.checked_in_at, s.checked_out_at, s.reported_at, s.actual_duration_min,
            ci.id AS check_in_id, ci.lat AS check_in_lat, ci.lng AS check_in_lng,
            ci.distance_m AS check_in_distance_m, ci.accuracy_m AS check_in_accuracy_m,
            ci.server_time AS check_in_server_time, ci.anomaly_flags AS check_in_anomaly_flags,
            ci.reason AS check_in_reason, ci.selfie_key AS check_in_selfie_key,
            co.id AS check_out_id, co.lat AS check_out_lat, co.lng AS check_out_lng,
            co.distance_m AS check_out_distance_m, co.accuracy_m AS check_out_accuracy_m,
            co.server_time AS check_out_server_time, co.anomaly_flags AS check_out_anomaly_flags,
            co.reason AS check_out_reason
       FROM session_runs s
       LEFT JOIN attendances ci ON ci.session_id = s.session_id AND ci.type = 'check_in'
       LEFT JOIN attendances co ON co.session_id = s.session_id AND co.type = 'check_out'
      WHERE s.starts_at >= ($1::date::timestamp AT TIME ZONE $2)
        AND s.starts_at < (($1::date + INTERVAL '1 day')::timestamp AT TIME ZONE $2)
        AND ($3::uuid IS NULL OR s.branch_id = $3)
        AND ($4::uuid[] IS NULL OR s.branch_id = ANY($4::uuid[]))
        AND ($5::timestamptz IS NULL OR (s.starts_at, s.session_id) < ($5::timestamptz, $6::uuid))
      ORDER BY s.starts_at DESC, s.session_id DESC LIMIT $7`,
    [date, timezone, branchId || null, branchIds, cursor?.starts_at || null, cursor?.session_id || null, limit],
  );
  return rows;
}

async function findRun(client, sessionId) {
  const { rows } = await client.query('SELECT * FROM session_runs WHERE session_id = $1', [sessionId]);
  return rows[0] || null;
}

async function getAttendanceDetail(client, sessionId) {
  const { rows } = await client.query(
    `SELECT s.session_id, s.contract_id, s.branch_id, s.tutor_id, s.mode, s.starts_at, s.ends_at,
            s.status, s.checked_in_at, s.checked_out_at, s.reported_at, s.actual_duration_min,
            s.student_ids
       FROM session_runs s WHERE s.session_id = $1`, [sessionId],
  );
  return rows[0] || null;
}

async function listAttendanceRows(client, sessionId) {
  const { rows } = await client.query(
    `SELECT id, type, lat, lng, distance_m, accuracy_m, device_time, server_time,
            selfie_key, anomaly_flags, reason, device_info
       FROM attendances WHERE session_id = $1 ORDER BY server_time, id`, [sessionId],
  );
  return rows;
}

async function listReportEvaluations(client, sessionId) {
  const { rows } = await client.query(
    `SELECT r.session_id, r.subject_id, r.topic_id, r.material_notes, r.photo_keys,
            r.submitted_at, r.editable_until, r.updated_at,
            e.student_id, e.attendance, e.understanding_score, e.exercise_score, e.note_for_parent
       FROM session_reports r LEFT JOIN student_evaluations e ON e.session_id = r.session_id
      WHERE r.session_id = $1 ORDER BY e.student_id`, [sessionId],
  );
  if (!rows.length) return { report: null, students: [] };
  const { student_id: _studentId, attendance: _attendance, understanding_score: _understanding,
    exercise_score: _exercise, note_for_parent: _note, ...report } = rows[0];
  return { report, students: rows.filter((row) => row.student_id).map((row) => ({
    student_id: row.student_id, attendance: row.attendance, understanding_score: row.understanding_score,
    exercise_score: row.exercise_score, note_for_parent: row.note_for_parent,
  })) };
}

async function findReviewContext(client, sessionId, { forUpdate = false } = {}) {
  const { rows } = await client.query(
    `SELECT s.session_id, s.tenant_id, s.contract_id, s.branch_id, s.tutor_id, s.status,
            s.student_ids, a.id AS attendance_id, a.anomaly_flags
       FROM session_runs s JOIN attendances a ON a.session_id = s.session_id AND a.type = 'check_in'
      WHERE s.session_id = $1${forUpdate ? ' FOR UPDATE OF s, a' : ''}`, [sessionId],
  );
  return rows[0] || null;
}

async function insertAnomalyReview(client, values) {
  const { rows } = await client.query(
    `INSERT INTO anomaly_reviews (id, tenant_id, session_id, attendance_id, decision, note, reviewed_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [values.id, values.tenant_id, values.session_id, values.attendance_id, values.decision, values.note, values.reviewed_by],
  );
  return rows[0];
}

async function updateRunStatus(client, sessionId, fromStatus, toStatus, reportedAt = null) {
  const { rows } = await client.query(
    `UPDATE session_runs SET status = $3::text,
       reported_at = CASE WHEN $3::text = 'reported' THEN COALESCE($4::timestamptz, reported_at) ELSE reported_at END
      WHERE session_id = $1 AND status = $2 RETURNING *`, [sessionId, fromStatus, toStatus, reportedAt],
  );
  return rows[0] || null;
}

async function listReportReviews(client, { from, to, branchId, branchIds, scoreBelow, cursor, limit }) {
  const { rows } = await client.query(
    `SELECT s.session_id, s.branch_id, s.tutor_id, s.mode, s.starts_at, s.status,
            r.subject_id, r.topic_id, r.material_notes, r.photo_keys, r.submitted_at,
            e.student_id, e.attendance, e.understanding_score, e.exercise_score, e.note_for_parent
       FROM session_reports r
       JOIN session_runs s ON s.session_id = r.session_id
       JOIN student_evaluations e ON e.session_id = r.session_id
      WHERE ($1::date IS NULL OR s.starts_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Jakarta'))
        AND ($2::date IS NULL OR s.starts_at < (($2::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Jakarta'))
        AND ($3::uuid IS NULL OR s.branch_id = $3)
        AND ($4::uuid[] IS NULL OR s.branch_id = ANY($4::uuid[]))
        AND ($5::int IS NULL OR e.understanding_score < $5)
        AND ($6::timestamptz IS NULL OR (s.starts_at, s.session_id, e.student_id) < ($6::timestamptz, $7::uuid, $8::uuid))
      ORDER BY s.starts_at DESC, s.session_id DESC, e.student_id LIMIT $9`,
    [from || null, to || null, branchId || null, branchIds, scoreBelow, cursor?.starts_at || null,
      cursor?.session_id || null, cursor?.student_id || null, limit],
  );
  return rows;
}

module.exports = {
  listMonitor, findRun, getAttendanceDetail, listAttendanceRows, listReportEvaluations,
  findReviewContext, insertAnomalyReview, updateRunStatus, listReportReviews,
};
