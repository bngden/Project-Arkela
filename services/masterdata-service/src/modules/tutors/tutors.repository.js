'use strict';

/** Akses data modul "tutors". Semua tabel ber-RLS: client dari db.withTenant(); tenant_id tetap eksplisit. */

const SUMMARY = `t.id, t.user_id, t.full_name, t.gender, t.phone, t.email, t.tier_id, t.status, t.service_districts, t.rating, t.compliance_points, t.created_at`;
const DETAIL = `${SUMMARY}, t.domicile_address, t.bank_name, t.bank_account_enc, t.nik_enc, t.updated_at,
  ST_Y(t.domicile_point::geometry) AS domicile_lat, ST_X(t.domicile_point::geometry) AS domicile_lng`;

async function listTutors(client, { tenantId, status, subjectId, levelId, district, q, cursor, limit }) {
  const { rows } = await client.query(
    `SELECT ${SUMMARY}
       FROM tutors t
      WHERE t.tenant_id = $1
        AND ($2::text IS NULL OR t.status = $2)
        AND ($5::text IS NULL OR $5 = ANY(t.service_districts))
        AND ($6::text IS NULL OR t.full_name ILIKE '%' || $6 || '%' OR t.phone LIKE $6 || '%')
        AND ($7::uuid IS NULL OR t.id < $7)
        AND (($3::uuid IS NULL AND $4::uuid IS NULL) OR EXISTS (
              SELECT 1 FROM tutor_competencies c
               WHERE c.tutor_id = t.id AND c.tenant_id = $1
                 AND ($3::uuid IS NULL OR c.subject_id = $3)
                 AND ($4::uuid IS NULL OR c.level_id = $4)))
      ORDER BY t.id DESC
      LIMIT $8`,
    [tenantId, status || null, subjectId || null, levelId || null, district || null, q || null, cursor || null, limit + 1],
  );
  return rows;
}

async function findTutor(client, { tenantId, id }) {
  const { rows } = await client.query(`SELECT ${DETAIL} FROM tutors t WHERE t.id = $1 AND t.tenant_id = $2`, [id, tenantId]);
  return rows[0] || null;
}

async function findTutorByUserId(client, { tenantId, userId }) {
  const { rows } = await client.query(`SELECT ${DETAIL} FROM tutors t WHERE t.user_id = $1 AND t.tenant_id = $2`, [userId, tenantId]);
  return rows[0] || null;
}

async function findTutorForUpdate(client, { tenantId, id }) {
  const { rows } = await client.query('SELECT id, user_id, status FROM tutors WHERE id = $1 AND tenant_id = $2 FOR UPDATE', [id, tenantId]);
  return rows[0] || null;
}

async function phoneTaken(client, { tenantId, phone }) {
  const { rows } = await client.query('SELECT 1 FROM tutors WHERE tenant_id = $1 AND phone = $2', [tenantId, phone]);
  return rows.length > 0;
}

async function tierExists(client, { tenantId, id }) {
  const { rows } = await client.query('SELECT 1 FROM tutor_tiers WHERE id = $1 AND tenant_id = $2', [id, tenantId]);
  return rows.length > 0;
}

async function insertTutor(client, t) {
  await client.query(
    `INSERT INTO tutors (id, tenant_id, user_id, full_name, gender, phone, email, tier_id, status, domicile_address,
                         service_districts, bank_name, bank_account_enc, nik_enc)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', $9, $10, $11, $12, $13)`,
    [t.id, t.tenantId, t.userId, t.fullName, t.gender, t.phone, t.email ?? null, t.tierId ?? null, t.domicileAddress ?? null,
      t.serviceDistricts, t.bankName ?? null, t.bankAccountEnc ?? null, t.nikEnc ?? null],
  );
}

/** Kolom patch dari daftar putih tetap; titik domisili memakai ST_MakePoint(lng, lat). */
const PATCH_COLUMNS = {
  full_name: 'full_name', gender: 'gender', email: 'email', tier_id: 'tier_id', domicile_address: 'domicile_address',
  service_districts: 'service_districts', bank_name: 'bank_name', bank_account_enc: 'bank_account_enc', nik_enc: 'nik_enc',
};

async function updateTutor(client, { tenantId, id, patch }) {
  const params = [id, tenantId];
  const sets = [];
  for (const [field, column] of Object.entries(PATCH_COLUMNS)) {
    if (patch[field] !== undefined) {
      params.push(patch[field]);
      sets.push(`${column} = $${params.length}`);
    }
  }
  if (patch.domicile_point !== undefined) {
    if (patch.domicile_point === null) {
      sets.push('domicile_point = NULL');
    } else {
      params.push(patch.domicile_point.longitude, patch.domicile_point.latitude);
      sets.push(`domicile_point = ST_SetSRID(ST_MakePoint($${params.length - 1}, $${params.length}), 4326)::geography`);
    }
  }
  await client.query(`UPDATE tutors SET ${sets.join(', ')}, updated_at = now() WHERE id = $1 AND tenant_id = $2`, params);
}

async function setStatus(client, { tenantId, id, status }) {
  await client.query('UPDATE tutors SET status = $3, updated_at = now() WHERE id = $1 AND tenant_id = $2', [id, tenantId, status]);
}

async function countByStatus(client, { tenantId, status }) {
  const { rows } = await client.query('SELECT count(*)::int AS n FROM tutors WHERE tenant_id = $1 AND status = $2', [tenantId, status]);
  return rows[0].n;
}

async function listCompetencies(client, { tenantId, tutorId }) {
  const { rows } = await client.query(
    'SELECT subject_id, level_id, approved_at FROM tutor_competencies WHERE tutor_id = $1 AND tenant_id = $2 ORDER BY subject_id, level_id',
    [tutorId, tenantId],
  );
  return rows;
}

async function countSubjects(client, { tenantId, ids }) {
  const { rows } = await client.query('SELECT count(*)::int AS n FROM subjects WHERE tenant_id = $1 AND id = ANY($2::uuid[])', [tenantId, ids]);
  return rows[0].n;
}

async function countLevels(client, { tenantId, ids }) {
  const { rows } = await client.query('SELECT count(*)::int AS n FROM levels WHERE tenant_id = $1 AND id = ANY($2::uuid[])', [tenantId, ids]);
  return rows[0].n;
}

async function replaceCompetencies(client, { tenantId, tutorId, competencies }) {
  await client.query('DELETE FROM tutor_competencies WHERE tutor_id = $1 AND tenant_id = $2', [tutorId, tenantId]);
  for (const c of competencies) {
    await client.query(
      'INSERT INTO tutor_competencies (tutor_id, subject_id, level_id, tenant_id, approved_at) VALUES ($1, $2, $3, $4, now())',
      [tutorId, c.subject_id, c.level_id, tenantId],
    );
  }
}

async function listAvailabilities(client, { tenantId, tutorId }) {
  const { rows } = await client.query(
    `SELECT weekday, to_char(start_time, 'HH24:MI') AS start_time, to_char(end_time, 'HH24:MI') AS end_time
       FROM tutor_availabilities WHERE tutor_id = $1 AND tenant_id = $2 ORDER BY weekday, start_time`,
    [tutorId, tenantId],
  );
  return rows;
}

async function listUnavailableDates(client, { tenantId, tutorId }) {
  const { rows } = await client.query(
    `SELECT to_char(date, 'YYYY-MM-DD') AS date, reason FROM tutor_unavailable_dates WHERE tutor_id = $1 AND tenant_id = $2 ORDER BY date`,
    [tutorId, tenantId],
  );
  return rows;
}

async function replaceAvailabilities(client, { tenantId, tutorId, availabilities, uuid }) {
  await client.query('DELETE FROM tutor_availabilities WHERE tutor_id = $1 AND tenant_id = $2', [tutorId, tenantId]);
  for (const a of availabilities) {
    await client.query(
      'INSERT INTO tutor_availabilities (id, tenant_id, tutor_id, weekday, start_time, end_time) VALUES ($1, $2, $3, $4, $5, $6)',
      [uuid(), tenantId, tutorId, a.weekday, a.start_time, a.end_time],
    );
  }
}

async function replaceUnavailableDates(client, { tenantId, tutorId, dates, uuid }) {
  await client.query('DELETE FROM tutor_unavailable_dates WHERE tutor_id = $1 AND tenant_id = $2', [tutorId, tenantId]);
  for (const d of dates) {
    await client.query(
      'INSERT INTO tutor_unavailable_dates (id, tenant_id, tutor_id, date, reason) VALUES ($1, $2, $3, $4::date, $5)',
      [uuid(), tenantId, tutorId, d.date, d.reason ?? null],
    );
  }
}

async function listDocuments(client, { tenantId, tutorId }) {
  const { rows } = await client.query(
    'SELECT id, type, verified_at, created_at FROM tutor_documents WHERE tutor_id = $1 AND tenant_id = $2 ORDER BY created_at',
    [tutorId, tenantId],
  );
  return rows;
}

module.exports = {
  listTutors, findTutor, findTutorByUserId, findTutorForUpdate, phoneTaken, tierExists, insertTutor, updateTutor, setStatus,
  countByStatus, listCompetencies, countSubjects, countLevels, replaceCompetencies, listAvailabilities, listUnavailableDates,
  replaceAvailabilities, replaceUnavailableDates, listDocuments,
};
