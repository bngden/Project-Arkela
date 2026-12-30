'use strict';

/**
 * Akses data modul "academics". Semua tabel ber-RLS: panggil dengan client dari db.withTenant().
 * Filter tenant_id tetap eksplisit sebagai lapisan kedua.
 */

async function listLevels(client, tenantId) {
  const { rows } = await client.query('SELECT id, code, name, sort_order FROM levels WHERE tenant_id = $1 ORDER BY sort_order, code', [tenantId]);
  return rows;
}

async function listSubjects(client, tenantId) {
  const { rows } = await client.query('SELECT id, code, name FROM subjects WHERE tenant_id = $1 ORDER BY name', [tenantId]);
  return rows;
}

async function listTopics(client, { tenantId, subjectId, levelId, cursor, limit }) {
  const { rows } = await client.query(
    `SELECT id, subject_id, level_id, name, sort_order
       FROM topics
      WHERE tenant_id = $1
        AND ($2::uuid IS NULL OR subject_id = $2)
        AND ($3::uuid IS NULL OR level_id = $3)
        AND ($4::uuid IS NULL OR id > $4)
      ORDER BY id
      LIMIT $5`,
    [tenantId, subjectId || null, levelId || null, cursor || null, limit + 1],
  );
  return rows;
}

const PACKAGE_COLUMNS = `p.id, p.code, p.name, p.class_type, p.max_students, p.mode, p.billing_scheme, p.session_duration_min,
  p.quota_sessions, p.price_per_session, p.tutor_fee_per_session, p.transport_fee, p.transport_billing, p.registration_fee,
  p.is_active, p.is_public, p.created_at, p.updated_at,
  COALESCE((SELECT array_agg(ps.subject_id ORDER BY ps.subject_id) FROM package_subjects ps WHERE ps.package_id = p.id), '{}') AS subject_ids`;

async function listPackages(client, { tenantId, isActive, cursor, limit }) {
  const { rows } = await client.query(
    `SELECT ${PACKAGE_COLUMNS}
       FROM packages p
      WHERE p.tenant_id = $1
        AND ($2::boolean IS NULL OR p.is_active = $2)
        AND ($3::uuid IS NULL OR p.id < $3)
      ORDER BY p.id DESC
      LIMIT $4`,
    [tenantId, isActive ?? null, cursor || null, limit + 1],
  );
  return rows;
}

async function findPackage(client, { tenantId, id }) {
  const { rows } = await client.query(`SELECT ${PACKAGE_COLUMNS} FROM packages p WHERE p.id = $1 AND p.tenant_id = $2`, [id, tenantId]);
  return rows[0] || null;
}

/** Katalog publik: TIDAK memuat honor tentor (tutor_fee_per_session) maupun data internal lain. */
async function listPublicPackages(client, tenantId) {
  const { rows } = await client.query(
    `SELECT p.id, p.code, p.name, p.class_type, p.max_students, p.mode, p.billing_scheme, p.session_duration_min,
            p.quota_sessions, p.price_per_session, p.transport_fee, p.transport_billing, p.registration_fee,
            COALESCE((SELECT array_agg(s.name ORDER BY s.name) FROM package_subjects ps JOIN subjects s ON s.id = ps.subject_id WHERE ps.package_id = p.id), '{}') AS subjects
       FROM packages p
      WHERE p.tenant_id = $1 AND p.is_active AND p.is_public
      ORDER BY p.price_per_session, p.name`,
    [tenantId],
  );
  return rows;
}

async function findPackageByCodeForUpdate(client, { tenantId, code }) {
  const { rows } = await client.query('SELECT * FROM packages WHERE tenant_id = $1 AND code = $2 FOR UPDATE', [tenantId, code]);
  return rows[0] || null;
}

const WRITABLE = [
  'name', 'class_type', 'max_students', 'mode', 'billing_scheme', 'session_duration_min', 'quota_sessions',
  'price_per_session', 'tutor_fee_per_session', 'transport_fee', 'transport_billing', 'registration_fee', 'is_active', 'is_public',
];

async function insertPackage(client, { id, tenantId, code, values }) {
  const cols = ['id', 'tenant_id', 'code', ...WRITABLE];
  const params = [id, tenantId, code, ...WRITABLE.map((c) => values[c])];
  const marks = params.map((_, i) => `$${i + 1}`);
  await client.query(`INSERT INTO packages (${cols.join(', ')}) VALUES (${marks.join(', ')})`, params);
}

async function updatePackage(client, { id, tenantId, values }) {
  const params = [id, tenantId, ...WRITABLE.map((c) => values[c])];
  const sets = WRITABLE.map((c, i) => `${c} = $${i + 3}`);
  await client.query(`UPDATE packages SET ${sets.join(', ')}, updated_at = now() WHERE id = $1 AND tenant_id = $2`, params);
}

async function countSubjects(client, { tenantId, ids }) {
  const { rows } = await client.query('SELECT count(*)::int AS n FROM subjects WHERE tenant_id = $1 AND id = ANY($2::uuid[])', [tenantId, ids]);
  return rows[0].n;
}

async function replacePackageSubjects(client, { tenantId, packageId, subjectIds }) {
  await client.query('DELETE FROM package_subjects WHERE package_id = $1 AND tenant_id = $2', [packageId, tenantId]);
  for (const subjectId of subjectIds) {
    await client.query('INSERT INTO package_subjects (package_id, subject_id, tenant_id) VALUES ($1, $2, $3)', [packageId, subjectId, tenantId]);
  }
}

async function holidayExists(client, { tenantId, branchId, date }) {
  const { rows } = await client.query(
    'SELECT 1 FROM holidays WHERE tenant_id = $1 AND date = $2::date AND branch_id IS NOT DISTINCT FROM $3::uuid',
    [tenantId, date, branchId || null],
  );
  return rows.length > 0;
}

async function insertHoliday(client, { id, tenantId, branchId, date, name }) {
  const { rows } = await client.query(
    `INSERT INTO holidays (id, tenant_id, branch_id, date, name) VALUES ($1, $2, $3, $4::date, $5)
     RETURNING id, branch_id, to_char(date, 'YYYY-MM-DD') AS date, name`,
    [id, tenantId, branchId || null, date, name],
  );
  return rows[0];
}

async function listHolidays(client, { tenantId, branchIds }) {
  const { rows } = await client.query(
    `SELECT id, branch_id, to_char(date, 'YYYY-MM-DD') AS date, name FROM holidays
      WHERE tenant_id = $1 AND date >= CURRENT_DATE - 30
        AND ($2::uuid[] IS NULL OR branch_id IS NULL OR branch_id = ANY($2::uuid[]))
      ORDER BY date LIMIT 200`, [tenantId, branchIds],
  );
  return rows;
}

module.exports = {
  listHolidays,
  listLevels, listSubjects, listTopics, listPackages, findPackage, listPublicPackages, findPackageByCodeForUpdate,
  insertPackage, updatePackage, countSubjects, replacePackageSubjects, holidayExists, insertHoliday,
};
