'use strict';

/** Akses data modul "imports". Tabel ber-RLS: client dari db.withTenant(); tenant_id tetap eksplisit. */

const JOB_COLUMNS = 'id, type, object_key, status, total_rows, success_rows, failed_rows, errors, created_by, created_at, finished_at';

async function insertJob(client, j) {
  await client.query(
    `INSERT INTO import_jobs (id, tenant_id, type, object_key, status, total_rows, failed_rows, errors, created_by)
     VALUES ($1, $2, $3, $4, 'preview', $5, $6, $7::jsonb, $8)`,
    [j.id, j.tenantId, j.type, j.objectKey, j.totalRows, j.failedRows, JSON.stringify(j.errors), j.createdBy ?? null],
  );
}

async function findJob(client, { tenantId, id }) {
  const { rows } = await client.query(`SELECT ${JOB_COLUMNS} FROM import_jobs WHERE id = $1 AND tenant_id = $2`, [id, tenantId]);
  return rows[0] || null;
}

/** Atomik: hanya satu konfirmasi yang menang (preview -> queued); yang kedua mendapat null -> 409. */
async function claimForConfirm(client, { tenantId, id }) {
  const { rows } = await client.query(
    `UPDATE import_jobs SET status = 'queued' WHERE id = $1 AND tenant_id = $2 AND status = 'preview' RETURNING ${JOB_COLUMNS}`,
    [id, tenantId],
  );
  return rows[0] || null;
}

async function markRunning(client, { tenantId, id }) {
  await client.query(
    "UPDATE import_jobs SET status = 'running', success_rows = 0, failed_rows = 0, errors = '[]'::jsonb WHERE id = $1 AND tenant_id = $2 AND status = 'queued'",
    [id, tenantId],
  );
}

async function saveProgress(client, { tenantId, id, successRows, failedRows, errors }) {
  await client.query(
    'UPDATE import_jobs SET success_rows = $3, failed_rows = $4, errors = $5::jsonb WHERE id = $1 AND tenant_id = $2',
    [id, tenantId, successRows, failedRows, JSON.stringify(errors)],
  );
}

async function finishJob(client, { tenantId, id, status, successRows, failedRows, errors }) {
  await client.query(
    `UPDATE import_jobs SET status = $3, success_rows = $4, failed_rows = $5, errors = $6::jsonb, finished_at = now()
      WHERE id = $1 AND tenant_id = $2`,
    [id, tenantId, status, successRows, failedRows, JSON.stringify(errors)],
  );
}

/** Jenjang dicocokkan lewat kode ATAU nama (huruf kecil) agar templat Excel mudah diisi. */
async function levelsByKey(client, { tenantId }) {
  const { rows } = await client.query('SELECT id, code, name FROM levels WHERE tenant_id = $1', [tenantId]);
  const map = new Map();
  for (const r of rows) {
    map.set(String(r.code).toLowerCase(), r.id);
    map.set(String(r.name).toLowerCase(), r.id);
  }
  return map;
}

async function existingPhones(client, { tenantId, phones }) {
  if (!phones.length) return new Set();
  const { rows } = await client.query(
    'SELECT primary_phone FROM families WHERE tenant_id = $1 AND primary_phone = ANY($2::text[])',
    [tenantId, phones],
  );
  return new Set(rows.map((r) => r.primary_phone));
}

/** Keluarga hasil impor: consent_at kosong dan wa_opt_in=false (persetujuan UU PDP belum pernah dikumpulkan). */
async function insertImportedFamily(client, f) {
  await client.query(
    `INSERT INTO families (id, tenant_id, name, primary_phone, email, lead_source, wa_opt_in, consent_at)
     VALUES ($1, $2, $3, $4, $5, 'import', false, NULL)`,
    [f.id, f.tenantId, f.name, f.primaryPhone, f.email ?? null],
  );
}

async function savepoint(client) { await client.query('SAVEPOINT import_row'); }
async function rollbackToSavepoint(client) { await client.query('ROLLBACK TO SAVEPOINT import_row'); }
async function releaseSavepoint(client) { await client.query('RELEASE SAVEPOINT import_row'); }

module.exports = {
  insertJob, findJob, claimForConfirm, markRunning, saveProgress, finishJob, levelsByKey, existingPhones, insertImportedFamily,
  savepoint, rollbackToSavepoint, releaseSavepoint,
};
