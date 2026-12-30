'use strict';


/**
 * Akses data modul "sessions" — Scheduling Service.
 * Hanya SQL berparameter ($1, $2, ...) terhadap tabel milik service ini (lihat migrations/).
 * Setiap fungsi menerima `client` sebagai argumen pertama. Tanpa logika bisnis.
 */
async function listSessions(client, filters) {
  const { rows } = await client.query(
    `SELECT s.id, s.tenant_id, s.branch_id, s.contract_id, s.schedule_pattern_id, s.tutor_id, s.room_id,
            s.mode, s.starts_at, s.ends_at, s.status, s.is_substitution, s.rescheduled_from_id,
            s.cancel_reason, s.reported_at, s.created_at, s.updated_at,
            COALESCE((SELECT array_agg(ss.student_id ORDER BY ss.student_id)
                        FROM session_students ss WHERE ss.session_id = s.id), '{}'::uuid[]) AS student_ids
       FROM sessions s
      WHERE ($1::date IS NULL OR (s.starts_at >= ($1::date::timestamp AT TIME ZONE $2)
        AND s.starts_at < (($1::date + INTERVAL '1 day')::timestamp AT TIME ZONE $2)))
        AND ($3::timestamptz IS NULL OR s.starts_at >= $3)
        AND ($4::timestamptz IS NULL OR s.starts_at < $4)
        AND ($5::uuid IS NULL OR s.branch_id = $5)
        AND ($6::uuid[] IS NULL OR s.branch_id = ANY($6::uuid[]))
        AND ($7::uuid IS NULL OR s.tutor_id = $7)
        AND ($8::text IS NULL OR s.status = $8)
        AND ($9::timestamptz IS NULL OR (s.starts_at, s.id) > ($9::timestamptz, $10::uuid))
        AND ($12::uuid[] IS NULL OR EXISTS (SELECT 1 FROM contract_snapshots c
              WHERE c.contract_id = s.contract_id AND c.family_id = ANY($12::uuid[])))
        AND ($13::uuid[] IS NULL OR EXISTS (SELECT 1 FROM session_students ss
              WHERE ss.session_id = s.id AND ss.student_id = ANY($13::uuid[])))
      ORDER BY s.starts_at, s.id LIMIT $11`,
    [filters.date || null, filters.timezone, filters.from || null, filters.to || null,
      filters.branch_id || null, filters.branch_ids, filters.tutor_id || null, filters.status || null,
      filters.cursorStartsAt || null, filters.cursorId || null, filters.limit,
      filters.family_ids || null, filters.student_ids || null],
  );
  return rows;
}

async function findSession(client, id, { forUpdate = false } = {}) {
  // OF s: PostgreSQL menolak FOR UPDATE pada sisi nullable LEFT JOIN.
  const lock = forUpdate ? ' FOR UPDATE OF s' : '';
  const { rows } = await client.query(
    `SELECT s.*, c.family_id,
            CASE WHEN s.reference_point IS NULL THEN NULL
              ELSE jsonb_build_object('lat', ST_Y(s.reference_point::geometry), 'lng', ST_X(s.reference_point::geometry))
            END AS reference_point,
            COALESCE((SELECT array_agg(ss.student_id ORDER BY ss.student_id)
                        FROM session_students ss WHERE ss.session_id = s.id), '{}'::uuid[]) AS student_ids
       FROM sessions s
       LEFT JOIN contract_snapshots c ON c.contract_id = s.contract_id
      WHERE s.id = $1${lock}`, [id],
  );
  return rows[0] || null;
}

async function listStatusHistory(client, sessionId) {
  const { rows } = await client.query(
    'SELECT * FROM session_status_histories WHERE session_id = $1 ORDER BY changed_at, id', [sessionId],
  );
  return rows;
}

async function insertStatusHistory(client, values) {
  const { rows } = await client.query(
    `INSERT INTO session_status_histories (id, tenant_id, session_id, from_status, to_status, reason, changed_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [values.id, values.tenant_id, values.session_id, values.from_status, values.to_status, values.reason, values.changed_by],
  );
  return rows[0];
}

async function updateSessionStatus(client, id, status, reason = null) {
  const { rows } = await client.query(
    `UPDATE sessions SET status = $2::text, cancel_reason = CASE WHEN $2::text = 'cancelled' THEN $3::text ELSE cancel_reason END,
            updated_at = now() WHERE id = $1 RETURNING *`, [id, status, reason],
  );
  return rows[0] || null;
}

async function insertReplacementSession(client, values) {
  const point = values.reference_point;
  const { rows } = await client.query(
    `INSERT INTO sessions
       (id, tenant_id, branch_id, contract_id, schedule_pattern_id, tutor_id, room_id, mode,
        starts_at, ends_at, reference_point, meeting_url, is_substitution, rescheduled_from_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
        CASE WHEN $11::double precision IS NULL OR $12::double precision IS NULL THEN NULL
             ELSE ST_SetSRID(ST_MakePoint($12::double precision, $11::double precision),4326)::geography END,
        $13,$14,$15) RETURNING *`,
    [values.id, values.tenant_id, values.branch_id, values.contract_id, values.schedule_pattern_id,
      values.tutor_id, values.room_id, values.mode, values.starts_at, values.ends_at,
      point ? point.lat : null, point ? point.lng : null, values.meeting_url,
      values.is_substitution, values.rescheduled_from_id],
  );
  return rows[0];
}

async function getSessionStudentIds(client, sessionId) {
  const { rows } = await client.query('SELECT student_id FROM session_students WHERE session_id = $1 ORDER BY student_id', [sessionId]);
  return rows.map((row) => row.student_id);
}

async function insertSessionStudents(client, tenantId, sessionId, studentIds) {
  if (!studentIds.length) return;
  await client.query(
    `INSERT INTO session_students (session_id, student_id, tenant_id)
     SELECT $1, student_id, $2 FROM unnest($3::uuid[]) AS student_id`, [sessionId, tenantId, studentIds],
  );
}

async function findPendingRequest(client, sessionId, requestedBy) {
  const { rows } = await client.query(
    `SELECT * FROM reschedule_requests
      WHERE session_id = $1 AND requested_by = $2 AND status = 'pending'
      ORDER BY created_at DESC LIMIT 1`, [sessionId, requestedBy],
  );
  return rows[0] || null;
}

async function insertRescheduleRequest(client, values) {
  const { rows } = await client.query(
    `INSERT INTO reschedule_requests
       (id, tenant_id, session_id, requested_by, requester_role, type, proposed_starts_at, reason)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [values.id, values.tenant_id, values.session_id, values.requested_by, values.requester_role,
      values.type, values.proposed_starts_at || null, values.reason],
  );
  return rows[0];
}

async function findRescheduleRequest(client, id, { forUpdate = false } = {}) {
  const lock = forUpdate ? ' FOR UPDATE' : '';
  const { rows } = await client.query(`SELECT * FROM reschedule_requests WHERE id = $1${lock}`, [id]);
  return rows[0] || null;
}

async function decideRescheduleRequest(client, id, { decision, decidedBy, reason }) {
  const { rows } = await client.query(
    `UPDATE reschedule_requests SET status = $2, decided_by = $3, decided_at = now(),
            reason = CASE WHEN $4::text IS NULL THEN reason ELSE reason || E'\\n' || $4 END
      WHERE id = $1 AND status = 'pending' RETURNING *`, [id, decision, decidedBy, reason || null],
  );
  return rows[0] || null;
}

async function listPotentialConflicts(client, input) {
  const { rows } = await client.query(
    `SELECT s.id, s.branch_id, s.room_id, s.tutor_id, s.mode, s.starts_at, s.ends_at,
            CASE WHEN s.reference_point IS NULL THEN NULL
              ELSE jsonb_build_object('lat', ST_Y(s.reference_point::geometry), 'lng', ST_X(s.reference_point::geometry))
            END AS reference_point,
            COALESCE((SELECT array_agg(ss.student_id ORDER BY ss.student_id)
                        FROM session_students ss WHERE ss.session_id = s.id), '{}'::uuid[]) AS student_ids
       FROM sessions s
      WHERE s.status NOT IN ('cancelled', 'rescheduled')
        AND s.starts_at < $2::timestamptz AND s.ends_at > $1::timestamptz
        AND (($3::uuid IS NOT NULL AND s.tutor_id = $3)
          OR ($4::uuid IS NOT NULL AND s.room_id = $4)
          OR (cardinality($5::uuid[]) > 0 AND EXISTS (
            SELECT 1 FROM session_students ss WHERE ss.session_id = s.id AND ss.student_id = ANY($5::uuid[]))))
      ORDER BY s.starts_at, s.id`,
    [input.start, input.end, input.tutor_id || null, input.room_id || null, input.student_ids],
  );
  return rows;
}

async function listRescheduleRequests(client, { status, requestedBy, branchIds, limit }) {
  const { rows } = await client.query(
    `SELECT r.id, r.session_id, r.requester_role, r.type, r.proposed_starts_at, r.reason, r.status,
            r.decided_at, r.created_at, s.starts_at, s.ends_at, s.mode, s.tutor_id, s.branch_id, s.contract_id
       FROM reschedule_requests r JOIN sessions s ON s.id = r.session_id
      WHERE ($1::text IS NULL OR r.status = $1)
        AND ($2::uuid IS NULL OR r.requested_by = $2)
        AND ($3::uuid[] IS NULL OR s.branch_id = ANY($3::uuid[]))
      ORDER BY r.created_at DESC LIMIT $4`,
    [status || null, requestedBy, branchIds, limit],
  );
  return rows;
}

module.exports = {
  listRescheduleRequests,
  listSessions, findSession, listStatusHistory, insertStatusHistory, updateSessionStatus,
  insertReplacementSession, getSessionStudentIds, insertSessionStudents,
  findPendingRequest, insertRescheduleRequest, findRescheduleRequest,
  decideRescheduleRequest, listPotentialConflicts,
};
