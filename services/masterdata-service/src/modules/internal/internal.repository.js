'use strict';

/**
 * Akses data modul "internal". Semua tabel ber-RLS: client dari db.withTenant(); tenant_id tetap eksplisit.
 * Endpoint ini dipakai service lain: HANYA kolom yang dibutuhkan pemanggil yang dikembalikan.
 */

/** Tentor yang memenuhi syarat tiket Bursa: approved + menguasai SEMUA mapel di jenjang itu + gender + area. */
async function findEligibleTutors(client, { tenantId, subjectIds, levelId, gender, district, limit }) {
  const { rows } = await client.query(
    `SELECT t.id, t.full_name, t.gender, t.tier_id, t.rating, t.service_districts
       FROM tutors t
      WHERE t.tenant_id = $1
        AND t.status = 'approved'
        AND ($4::text IS NULL OR t.gender = $4)
        AND ($5::text IS NULL OR $5 = ANY(t.service_districts))
        AND (SELECT count(DISTINCT c.subject_id) FROM tutor_competencies c
              WHERE c.tutor_id = t.id AND c.tenant_id = $1 AND ($3::uuid IS NULL OR c.level_id = $3) AND c.subject_id = ANY($2::uuid[])) = cardinality($2::uuid[])
      ORDER BY t.rating DESC NULLS LAST, t.id
      LIMIT $6`,
    [tenantId, subjectIds, levelId || null, gender || null, district || null, limit],
  );
  return rows;
}

async function findTutorSummary(client, { tenantId, id }) {
  const { rows } = await client.query(
    `SELECT t.id, t.user_id, t.full_name, t.gender, t.phone, t.email, t.status, t.tier_id, tt.code AS tier_code, tt.name AS tier_name
       FROM tutors t LEFT JOIN tutor_tiers tt ON tt.id = t.tier_id AND tt.tenant_id = t.tenant_id
      WHERE t.id = $1 AND t.tenant_id = $2`,
    [id, tenantId],
  );
  return rows[0] || null;
}

async function findPackageDetail(client, { tenantId, id }) {
  const { rows } = await client.query(
    `SELECT p.id, p.code, p.name, p.class_type, p.max_students, p.mode, p.billing_scheme, p.session_duration_min, p.quota_sessions,
            p.price_per_session, p.tutor_fee_per_session, p.transport_fee, p.transport_billing, p.registration_fee, p.is_active,
            COALESCE((SELECT array_agg(ps.subject_id ORDER BY ps.subject_id) FROM package_subjects ps WHERE ps.package_id = p.id), '{}') AS subject_ids
       FROM packages p WHERE p.id = $1 AND p.tenant_id = $2`,
    [id, tenantId],
  );
  return rows[0] || null;
}

async function findFamilyByLead(client, { tenantId, leadId }) {
  const { rows } = await client.query('SELECT id FROM families WHERE tenant_id = $1 AND lead_id = $2', [tenantId, leadId]);
  return rows[0] || null;
}

async function listStudentIds(client, { tenantId, familyId }) {
  const { rows } = await client.query('SELECT id FROM students WHERE family_id = $1 AND tenant_id = $2 ORDER BY created_at, id', [familyId, tenantId]);
  return rows.map((r) => r.id);
}

async function insertFamilyFromLead(client, f) {
  await client.query(
    `INSERT INTO families (id, tenant_id, name, primary_phone, email, lead_id, lead_source, wa_opt_in, consent_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())`,
    [f.id, f.tenantId, f.name, f.primaryPhone, f.email ?? null, f.leadId, f.leadSource ?? null, f.waOptIn],
  );
}

async function levelsExist(client, { tenantId, ids }) {
  const { rows } = await client.query('SELECT count(*)::int AS n FROM levels WHERE tenant_id = $1 AND id = ANY($2::uuid[])', [tenantId, ids]);
  return rows[0].n === ids.length;
}

async function findContacts(client, { tenantId, id }) {
  const { rows } = await client.query(
    'SELECT id, name, primary_phone, email, wa_opt_in, parent_user_id FROM families WHERE id = $1 AND tenant_id = $2',
    [id, tenantId],
  );
  return rows[0] || null;
}

async function findAddress(client, { tenantId, id }) {
  const { rows } = await client.query(
    `SELECT id, family_id, label, address_text, district, city, place_id, is_default,
            ST_Y(location::geometry) AS latitude, ST_X(location::geometry) AS longitude
       FROM family_addresses WHERE id = $1 AND tenant_id = $2`,
    [id, tenantId],
  );
  return rows[0] || null;
}

async function findTutorByUser(client, { tenantId, userId }) {
  const { rows } = await client.query('SELECT id, user_id, status FROM tutors WHERE user_id = $1 AND tenant_id = $2', [userId, tenantId]);
  return rows[0] || null;
}

/** Satu baris per pasangan keluarga-siswa; keluarga tanpa siswa tetap muncul dengan student_id null. */
async function listFamiliesByParent(client, { tenantId, userId }) {
  const { rows } = await client.query(
    `SELECT f.id AS family_id, s.id AS student_id
       FROM families f LEFT JOIN students s ON s.family_id = f.id AND s.tenant_id = f.tenant_id
      WHERE f.parent_user_id = $1 AND f.tenant_id = $2
      ORDER BY f.created_at, f.id, s.created_at, s.id`,
    [userId, tenantId],
  );
  return rows;
}

async function listStudentIdsByUser(client, { tenantId, userId }) {
  const { rows } = await client.query('SELECT id FROM students WHERE user_id = $1 AND tenant_id = $2 ORDER BY created_at, id', [userId, tenantId]);
  return rows.map((r) => r.id);
}

module.exports = {
  findEligibleTutors, findTutorSummary, findPackageDetail, findFamilyByLead, listStudentIds, insertFamilyFromLead, levelsExist,
  findContacts, findAddress,
  findTutorByUser, listFamiliesByParent, listStudentIdsByUser,
};
