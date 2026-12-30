'use strict';

/** Akses data modul "families". Semua tabel ber-RLS: client dari db.withTenant(); tenant_id tetap eksplisit. */

const FAMILY_COLUMNS = 'id, name, primary_phone, email, parent_user_id, lead_source, wa_opt_in, consent_at, created_at';

async function listFamilies(client, { tenantId, q, cursor, limit }) {
  const { rows } = await client.query(
    `SELECT ${FAMILY_COLUMNS}
       FROM families
      WHERE tenant_id = $1
        AND ($2::text IS NULL OR name ILIKE '%' || $2 || '%' OR primary_phone LIKE $2 || '%')
        AND ($3::uuid IS NULL OR id < $3)
      ORDER BY id DESC
      LIMIT $4`,
    [tenantId, q || null, cursor || null, limit + 1],
  );
  return rows;
}

async function findFamily(client, { tenantId, id }) {
  const { rows } = await client.query(`SELECT ${FAMILY_COLUMNS} FROM families WHERE id = $1 AND tenant_id = $2`, [id, tenantId]);
  return rows[0] || null;
}

/** Keluarga milik akun orang tua; bila lebih dari satu, yang paling lama terdaftar. */
async function findFamilyIdByParent(client, { tenantId, userId }) {
  const { rows } = await client.query('SELECT id FROM families WHERE parent_user_id = $1 AND tenant_id = $2 ORDER BY created_at, id LIMIT 1', [userId, tenantId]);
  return rows[0]?.id || null;
}

async function findFamilyForUpdate(client, { tenantId, id }) {
  const { rows } = await client.query('SELECT id FROM families WHERE id = $1 AND tenant_id = $2 FOR UPDATE', [id, tenantId]);
  return rows[0] || null;
}

async function phoneTaken(client, { tenantId, phone }) {
  const { rows } = await client.query('SELECT 1 FROM families WHERE tenant_id = $1 AND primary_phone = $2', [tenantId, phone]);
  return rows.length > 0;
}

async function insertFamily(client, f) {
  await client.query(
    `INSERT INTO families (id, tenant_id, name, primary_phone, email, lead_source, wa_opt_in, consent_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now())`,
    [f.id, f.tenantId, f.name, f.primaryPhone, f.email ?? null, f.leadSource ?? null, f.waOptIn],
  );
}

const ADDRESS_COLUMNS = `id, label, address_text, district, city, place_id, is_default,
  ST_Y(location::geometry) AS latitude, ST_X(location::geometry) AS longitude`;

async function listAddresses(client, { tenantId, familyId }) {
  const { rows } = await client.query(
    `SELECT ${ADDRESS_COLUMNS} FROM family_addresses WHERE family_id = $1 AND tenant_id = $2 ORDER BY is_default DESC, label`,
    [familyId, tenantId],
  );
  return rows;
}

async function insertAddress(client, a) {
  const hasPoint = a.lat !== null && a.lat !== undefined;
  await client.query(
    `INSERT INTO family_addresses (id, tenant_id, family_id, label, address_text, district, city, place_id, location, is_default)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8,
             CASE WHEN $9::boolean THEN ST_SetSRID(ST_MakePoint($10::float8, $11::float8), 4326)::geography ELSE NULL END, $12)`,
    [a.id, a.tenantId, a.familyId, a.label, a.addressText, a.district ?? null, a.city ?? null, a.placeId ?? null,
      hasPoint, hasPoint ? a.lng : null, hasPoint ? a.lat : null, a.isDefault],
  );
}

async function clearDefaultAddress(client, { tenantId, familyId }) {
  await client.query('UPDATE family_addresses SET is_default = false WHERE family_id = $1 AND tenant_id = $2', [familyId, tenantId]);
}

async function countAddresses(client, { tenantId, familyId }) {
  const { rows } = await client.query('SELECT count(*)::int AS n FROM family_addresses WHERE family_id = $1 AND tenant_id = $2', [familyId, tenantId]);
  return rows[0].n;
}

const STUDENT_COLUMNS = `id, family_id, full_name, gender, to_char(birth_date, 'YYYY-MM-DD') AS birth_date, school, level_id, grade,
  user_id, pedagogical_profile, medical_notes_enc, status, created_at`;

async function listStudents(client, { tenantId, familyId }) {
  const { rows } = await client.query(`SELECT ${STUDENT_COLUMNS} FROM students WHERE family_id = $1 AND tenant_id = $2 ORDER BY created_at`, [familyId, tenantId]);
  return rows;
}

async function findStudent(client, { tenantId, id }) {
  const { rows } = await client.query(`SELECT ${STUDENT_COLUMNS} FROM students WHERE id = $1 AND tenant_id = $2`, [id, tenantId]);
  return rows[0] || null;
}

async function findStudentForUpdate(client, { tenantId, id }) {
  const { rows } = await client.query('SELECT id, status FROM students WHERE id = $1 AND tenant_id = $2 FOR UPDATE', [id, tenantId]);
  return rows[0] || null;
}

async function countActiveStudents(client, tenantId) {
  const { rows } = await client.query("SELECT count(*)::int AS n FROM students WHERE tenant_id = $1 AND status = 'active'", [tenantId]);
  return rows[0].n;
}

async function levelExists(client, { tenantId, id }) {
  const { rows } = await client.query('SELECT 1 FROM levels WHERE id = $1 AND tenant_id = $2', [id, tenantId]);
  return rows.length > 0;
}

async function insertStudent(client, s) {
  await client.query(
    `INSERT INTO students (id, tenant_id, family_id, full_name, gender, birth_date, school, level_id, grade, pedagogical_profile, medical_notes_enc)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11)`,
    [s.id, s.tenantId, s.familyId, s.fullName, s.gender ?? null, s.birthDate ?? null, s.school ?? null, s.levelId ?? null,
      s.grade ?? null, JSON.stringify(s.pedagogicalProfile || {}), s.medicalNotesEnc ?? null],
  );
}

const STUDENT_PATCH = {
  full_name: 'full_name', gender: 'gender', birth_date: 'birth_date', school: 'school', level_id: 'level_id', grade: 'grade',
  medical_notes_enc: 'medical_notes_enc', status: 'status',
};

async function updateStudent(client, { tenantId, id, patch }) {
  const params = [id, tenantId];
  const sets = [];
  for (const [field, column] of Object.entries(STUDENT_PATCH)) {
    if (patch[field] !== undefined) {
      params.push(patch[field]);
      sets.push(`${column} = $${params.length}`);
    }
  }
  if (patch.pedagogical_profile !== undefined) {
    params.push(JSON.stringify(patch.pedagogical_profile));
    sets.push(`pedagogical_profile = $${params.length}::jsonb`);
  }
  await client.query(`UPDATE students SET ${sets.join(', ')} WHERE id = $1 AND tenant_id = $2`, params);
}

module.exports = {
  listFamilies, findFamily, findFamilyForUpdate, findFamilyIdByParent, phoneTaken, insertFamily, listAddresses, insertAddress, clearDefaultAddress,
  countAddresses, listStudents, findStudent, findStudentForUpdate, countActiveStudents, levelExists, insertStudent, updateStudent,
};
