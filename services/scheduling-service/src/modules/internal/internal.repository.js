'use strict';

async function findSessionForAttendance(client, id) {
  const { rows } = await client.query(
    `SELECT s.id, s.tenant_id, s.branch_id, s.contract_id, s.tutor_id, s.room_id,
            s.mode, s.starts_at, s.ends_at, s.status, s.is_substitution,
            s.meeting_url, s.reported_at,
            CASE WHEN s.reference_point IS NULL THEN NULL
              ELSE jsonb_build_object(
                'lat', ST_Y(s.reference_point::geometry),
                'lng', ST_X(s.reference_point::geometry)
              ) END AS reference_point
       FROM sessions s
      WHERE s.id = $1`,
    [id],
  );
  return rows[0] || null;
}

async function listSessionStudents(client, sessionId) {
  const { rows } = await client.query(
    'SELECT student_id FROM session_students WHERE session_id = $1 ORDER BY student_id', [sessionId],
  );
  return rows.map((row) => row.student_id);
}

async function listPotentialConflicts(client, { start, end, tutorId, roomId, studentIds }) {
  const { rows } = await client.query(
    `SELECT s.id, s.branch_id, s.room_id, s.tutor_id, s.mode, s.starts_at, s.ends_at,
            CASE WHEN s.reference_point IS NULL THEN NULL
              ELSE jsonb_build_object(
                'lat', ST_Y(s.reference_point::geometry),
                'lng', ST_X(s.reference_point::geometry)
              ) END AS reference_point,
            COALESCE((SELECT array_agg(ss.student_id ORDER BY ss.student_id)
                        FROM session_students ss WHERE ss.session_id = s.id), '{}'::uuid[]) AS student_ids
       FROM sessions s
      WHERE s.status NOT IN ('cancelled', 'rescheduled')
        AND s.starts_at < $2::timestamptz AND s.ends_at > $1::timestamptz
        AND (
          ($3::uuid IS NOT NULL AND s.tutor_id = $3)
          OR ($4::uuid IS NOT NULL AND s.room_id = $4)
          OR (cardinality($5::uuid[]) > 0 AND EXISTS (
            SELECT 1 FROM session_students ss
             WHERE ss.session_id = s.id AND ss.student_id = ANY($5::uuid[])
          ))
        )
      ORDER BY s.starts_at, s.id`,
    [start, end, tutorId || null, roomId || null, studentIds],
  );
  return rows;
}

async function getSessionStats(client, { start_date: startDate, end_date: endDate, branch_id: branchId }) {
  const { rows } = await client.query(
    `SELECT branch_id, mode,
            COUNT(*)::int AS session_count,
            COUNT(*) FILTER (WHERE status = 'scheduled')::int AS scheduled_count,
            COUNT(*) FILTER (WHERE status = 'on_hold')::int AS on_hold_count,
            COUNT(*) FILTER (WHERE status = 'ongoing')::int AS ongoing_count,
            COUNT(*) FILTER (WHERE status = 'done')::int AS done_count,
            COUNT(*) FILTER (WHERE status = 'reported')::int AS reported_count,
            COUNT(*) FILTER (WHERE status = 'disputed')::int AS disputed_count,
            COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled_count,
            COUNT(*) FILTER (WHERE status = 'no_show')::int AS no_show_count
       FROM sessions
      WHERE ($1::date IS NULL OR starts_at >= $1::date::timestamptz)
        AND ($2::date IS NULL OR starts_at < ($2::date + INTERVAL '1 day')::timestamptz)
        AND ($3::uuid IS NULL OR branch_id = $3)
      GROUP BY branch_id, mode
      ORDER BY branch_id, mode`,
    [startDate || null, endDate || null, branchId || null],
  );
  return rows;
}

module.exports = { findSessionForAttendance, listSessionStudents, listPotentialConflicts, getSessionStats };
