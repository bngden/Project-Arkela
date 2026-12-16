'use strict';


/**
 * Akses data modul "family" — Attendance & Session Service.
 * Hanya SQL berparameter ($1, $2, ...) terhadap tabel milik service ini (lihat migrations/).
 * Setiap fungsi menerima `client` sebagai argumen pertama. Tanpa logika bisnis.
 */
async function listFamilyReports(client, { studentIds, from, to, cursor, limit }) {
  const { rows } = await client.query(
    `SELECT r.session_id, r.subject_id, r.topic_id, r.material_notes, r.photo_keys,
            r.submitted_at, r.updated_at, s.contract_id, s.branch_id, s.tutor_id, s.mode,
            s.starts_at, s.actual_duration_min,
            e.student_id, e.attendance, e.understanding_score, e.exercise_score, e.note_for_parent
       FROM session_reports r
       JOIN session_runs s ON s.session_id = r.session_id
       JOIN student_evaluations e ON e.session_id = r.session_id
      WHERE e.student_id = ANY($1::uuid[])
        AND ($2::date IS NULL OR r.submitted_at >= ($2::date::timestamp AT TIME ZONE 'Asia/Jakarta'))
        AND ($3::date IS NULL OR r.submitted_at < (($3::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Jakarta'))
        AND ($4::timestamptz IS NULL OR (r.submitted_at, r.session_id, e.student_id) < ($4::timestamptz, $5::uuid, $6::uuid))
      ORDER BY r.submitted_at DESC, r.session_id DESC, e.student_id DESC LIMIT $7`,
    [studentIds, from || null, to || null, cursor?.submitted_at || null,
      cursor?.session_id || null, cursor?.student_id || null, limit],
  );
  return rows;
}

module.exports = { listFamilyReports };
