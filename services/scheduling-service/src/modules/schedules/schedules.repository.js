'use strict';


/**
 * Akses data modul "schedules" — Scheduling Service.
 * Hanya SQL berparameter ($1, $2, ...) terhadap tabel milik service ini (lihat migrations/).
 * Setiap fungsi menerima `client` sebagai argumen pertama. Tanpa logika bisnis.
 */
async function lockContractSnapshot(client, contractId) {
  const { rows } = await client.query(
    'SELECT * FROM contract_snapshots WHERE contract_id = $1 FOR UPDATE', [contractId],
  );
  return rows[0] || null;
}

async function listActivePatterns(client, contractId) {
  const { rows } = await client.query(
    `SELECT * FROM schedule_patterns
      WHERE contract_id = $1 AND status = 'active'
      ORDER BY weekday, start_time, id`, [contractId],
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

async function listContractSessions(client, contractId) {
  const { rows } = await client.query(
    'SELECT id, starts_at, ends_at, status FROM sessions WHERE contract_id = $1 ORDER BY starts_at, id', [contractId],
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
      point ? point.lat : null, point ? point.lng : null, values.meeting_url],
  );
  return rows[0];
}

async function insertSessionStudents(client, tenantId, sessionId, studentIds) {
  if (!studentIds.length) return;
  await client.query(
    `INSERT INTO session_students (session_id, student_id, tenant_id)
     SELECT $1, student_id, $2 FROM unnest($3::uuid[]) AS student_id`, [sessionId, tenantId, studentIds],
  );
}

async function updateSnapshotAsActive(client, contractId, tutorId) {
  const { rows } = await client.query(
    `UPDATE contract_snapshots SET status = 'active', tutor_id = $2, updated_at = now()
      WHERE contract_id = $1 RETURNING *`, [contractId, tutorId],
  );
  return rows[0] || null;
}

module.exports = {
  lockContractSnapshot, listActivePatterns, insertSchedulePattern,
  listContractSessions, insertSession, insertSessionStudents, updateSnapshotAsActive,
};
