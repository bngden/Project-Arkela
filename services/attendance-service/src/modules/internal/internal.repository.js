'use strict';


/**
 * Akses data modul "internal" — Attendance & Session Service.
 * Hanya SQL berparameter ($1, $2, ...) terhadap tabel milik service ini (lihat migrations/).
 * Setiap fungsi menerima `client` sebagai argumen pertama. Tanpa logika bisnis.
 */
async function getAttendanceStats(client, { from, to, branchId }) {
  const { rows } = await client.query(
    `WITH attendance_by_session AS (
       SELECT session_id,
              COUNT(*) FILTER (WHERE type = 'check_in')::int AS check_in_count,
              COUNT(*) FILTER (WHERE type = 'check_out')::int AS check_out_count,
              BOOL_OR(cardinality(anomaly_flags) > 0) AS has_anomaly,
              AVG(distance_m) FILTER (WHERE type = 'check_in') AS average_distance_m
         FROM attendances GROUP BY session_id
     )
     SELECT s.branch_id, s.tutor_id, COUNT(*)::int AS total_sessions,
            COUNT(*) FILTER (WHERE a.check_in_count > 0)::int AS checked_in_sessions,
            COUNT(*) FILTER (WHERE a.check_out_count > 0)::int AS checked_out_sessions,
            COUNT(*) FILTER (WHERE s.status = 'reported')::int AS reported_sessions,
            COUNT(*) FILTER (WHERE COALESCE(a.has_anomaly, false))::int AS anomalous_sessions,
            ROUND(AVG(a.average_distance_m)::numeric, 2) AS average_check_in_distance_m
       FROM session_runs s LEFT JOIN attendance_by_session a ON a.session_id = s.session_id
      WHERE ($1::date IS NULL OR s.starts_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Jakarta'))
        AND ($2::date IS NULL OR s.starts_at < (($2::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Jakarta'))
        AND ($3::uuid IS NULL OR s.branch_id = $3)
      GROUP BY s.branch_id, s.tutor_id ORDER BY s.branch_id, s.tutor_id`,
    [from || null, to || null, branchId || null],
  );
  return rows;
}

module.exports = { getAttendanceStats };
