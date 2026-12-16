'use strict';


/**
 * Akses data modul "leads" — CRM & Contract Service.
 * Hanya SQL berparameter ($1, $2, ...) terhadap tabel milik service ini (lihat migrations/).
 * Setiap fungsi menerima `client` sebagai argumen pertama. Tanpa logika bisnis.
 */
async function lockPhone(client, tenantId, phone) {
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`${tenantId}:${phone}`]);
}

async function findLeadByPhone(client, phone) {
  const { rows } = await client.query('SELECT id, status FROM leads WHERE phone = $1 LIMIT 1', [phone]);
  return rows[0] || null;
}

async function insertLead(client, lead) {
  const { rows } = await client.query(
    `INSERT INTO leads (
       id, tenant_id, branch_id, parent_name, phone, email, student_name,
       level_text, subjects_text, source, notes
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING *`,
    [lead.id, lead.tenant_id, lead.branch_id, lead.parent_name, lead.phone, lead.email,
      lead.student_name, lead.level_text, lead.subjects_text, lead.source, lead.notes],
  );
  return rows[0];
}

async function getLead(client, id, { forUpdate = false } = {}) {
  const { rows } = await client.query(`SELECT * FROM leads WHERE id = $1${forUpdate ? ' FOR UPDATE' : ''}`, [id]);
  return rows[0] || null;
}

async function listLeads(client, { branchId, source, status, branchIds, cursor, limit }) {
  const params = [branchId || null, source || null, status || null, branchIds, cursor ? cursor.created_at : null,
    cursor ? cursor.id : null, limit + 1];
  const { rows } = await client.query(
    `SELECT * FROM leads
      WHERE ($1::uuid IS NULL OR branch_id = $1)
        AND ($2::text IS NULL OR source = $2)
        AND ($3::text IS NULL OR status = $3)
        AND ($4::uuid[] IS NULL OR branch_id = ANY($4::uuid[]))
        AND ($5::timestamptz IS NULL OR (created_at, id) < ($5::timestamptz, $6::uuid))
      ORDER BY created_at DESC, id DESC
      LIMIT $7`, params,
  );
  return rows;
}

async function updateLead(client, id, changes) {
  const fields = [];
  const values = [id];
  for (const [column, value] of Object.entries(changes)) {
    values.push(value);
    fields.push(`${column} = $${values.length}`);
  }
  if (changes.status !== undefined) fields.push('last_status_changed_at = now()');
  const { rows } = await client.query(`UPDATE leads SET ${fields.join(', ')} WHERE id = $1 RETURNING *`, values);
  return rows[0] || null;
}

async function insertActivity(client, { id, leadId, type, note, createdBy }) {
  await client.query(
    `INSERT INTO lead_activities (id, tenant_id, lead_id, type, note, created_by)
     VALUES ($1, current_setting('app.current_tenant')::uuid, $2, $3, $4, $5)`,
    [id, leadId, type, note, createdBy || null],
  );
}

module.exports = { lockPhone, findLeadByPhone, insertLead, getLead, listLeads, updateLead, insertActivity };
