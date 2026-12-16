'use strict';


/**
 * Akses data modul "contracts" — CRM & Contract Service.
 * Hanya SQL berparameter ($1, $2, ...) terhadap tabel milik service ini (lihat migrations/).
 * Setiap fungsi menerima `client` sebagai argumen pertama. Tanpa logika bisnis.
 */
/**
 * Ambil nomor kontrak berikutnya. Pemanggil harus menjalankan fungsi ini di
 * transaksi tenant karena tabel sequence memakai RLS.
 */
async function nextContractCode(client, tenantId, branchCode, date) {
  const parsedDate = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(parsedDate.getTime())) throw new TypeError('Tanggal kode kontrak tidak valid.');
  const yymm = `${String(parsedDate.getUTCFullYear()).slice(-2)}${String(parsedDate.getUTCMonth() + 1).padStart(2, '0')}`;

  await client.query(
    `INSERT INTO contract_code_sequences (tenant_id, branch_code, yymm, last_number)
     VALUES ($1, $2, $3, 0)
     ON CONFLICT (tenant_id, branch_code, yymm) DO NOTHING`,
    [tenantId, branchCode, yymm],
  );
  const { rows } = await client.query(
    `SELECT last_number FROM contract_code_sequences
      WHERE tenant_id = $1 AND branch_code = $2 AND yymm = $3
      FOR UPDATE`,
    [tenantId, branchCode, yymm],
  );
  const nextNumber = Number(rows[0].last_number) + 1;
  if (nextNumber > 9999) throw new Error('Urutan kode kontrak untuk cabang dan bulan ini telah habis.');
  await client.query(
    `UPDATE contract_code_sequences SET last_number = $4
      WHERE tenant_id = $1 AND branch_code = $2 AND yymm = $3`,
    [tenantId, branchCode, yymm, nextNumber],
  );
  return `${branchCode}-${yymm}-${String(nextNumber).padStart(4, '0')}`;
}

async function findLead(client, id, { forUpdate = false } = {}) {
  const { rows } = await client.query(`SELECT * FROM leads WHERE id = $1${forUpdate ? ' FOR UPDATE' : ''}`, [id]);
  return rows[0] || null;
}

async function findTrial(client, id) {
  const { rows } = await client.query('SELECT * FROM contracts WHERE id = $1 AND is_trial = true', [id]);
  return rows[0] || null;
}

async function insertContract(client, contract) {
  const { rows } = await client.query(
    `INSERT INTO contracts (
       id, tenant_id, branch_id, code, lead_id, family_id, package_id, tutor_id,
       mode, family_address_id, room_id, meeting_url, session_duration_min,
       price_per_session, tutor_fee_per_session, transport_fee, transport_billing,
       registration_fee, quota_total, schedule_type, schedule, schedule_preference,
       status, start_date, end_date, custom_price_reason, created_by
     ) VALUES (
       $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
       $16, $17, $18, $19, $20, $21::jsonb, $22, $23, $24, $25, $26, $27
     ) RETURNING *`,
    [contract.id, contract.tenant_id, contract.branch_id, contract.code, contract.lead_id,
      contract.family_id, contract.package_id, contract.tutor_id, contract.mode,
      contract.family_address_id, contract.room_id, contract.meeting_url,
      contract.session_duration_min, contract.price_per_session, contract.tutor_fee_per_session,
      contract.transport_fee, contract.transport_billing, contract.registration_fee,
      contract.quota_total, contract.schedule_type, JSON.stringify(contract.schedule),
      contract.schedule_preference, contract.status, contract.start_date, contract.end_date,
      contract.custom_price_reason, contract.created_by],
  );
  return rows[0];
}

async function insertContractStudents(client, contractId, tenantId, studentIds) {
  for (const studentId of studentIds) {
    await client.query('INSERT INTO contract_students (contract_id, student_id, tenant_id) VALUES ($1, $2, $3)', [contractId, studentId, tenantId]);
  }
}

async function insertContractSubjects(client, contractId, tenantId, subjectIds) {
  for (const subjectId of subjectIds) {
    await client.query('INSERT INTO contract_subjects (contract_id, subject_id, tenant_id) VALUES ($1, $2, $3)', [contractId, subjectId, tenantId]);
  }
}

async function insertStatusHistory(client, { id, tenantId, contractId, fromStatus, toStatus, reason, changedBy }) {
  await client.query(
    `INSERT INTO contract_status_histories (id, tenant_id, contract_id, from_status, to_status, reason, changed_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, tenantId, contractId, fromStatus || null, toStatus, reason || null, changedBy || null],
  );
}

async function insertLeadStatusActivity(client, { id, leadId, fromStatus, toStatus, createdBy }) {
  await client.query(
    `INSERT INTO lead_activities (id, tenant_id, lead_id, type, note, created_by)
     VALUES ($1, current_setting('app.current_tenant')::uuid, $2, 'status_change', $3, $4)`,
    [id, leadId, `${fromStatus} -> ${toStatus}`, createdBy || null],
  );
}

async function updateLeadToConverted(client, leadId, familyId) {
  const { rows } = await client.query(
    `UPDATE leads SET status = 'converted', family_id = $2, last_status_changed_at = now()
      WHERE id = $1 RETURNING *`,
    [leadId, familyId],
  );
  return rows[0] || null;
}

async function listContracts(client, { status, branchId, tutorId, branchIds, cursor, limit }) {
  const params = [status || null, branchId || null, tutorId || null, branchIds,
    cursor ? cursor.created_at : null, cursor ? cursor.id : null, limit + 1];
  const { rows } = await client.query(
    `SELECT * FROM contracts
      WHERE ($1::text IS NULL OR status = $1)
        AND ($2::uuid IS NULL OR branch_id = $2)
        AND ($3::uuid IS NULL OR tutor_id = $3)
        AND ($4::uuid[] IS NULL OR branch_id = ANY($4::uuid[]))
        AND ($5::timestamptz IS NULL OR (created_at, id) < ($5::timestamptz, $6::uuid))
      ORDER BY created_at DESC, id DESC
      LIMIT $7`, params,
  );
  return rows;
}

async function getContract(client, id, { forUpdate = false } = {}) {
  const { rows } = await client.query(`SELECT * FROM contracts WHERE id = $1${forUpdate ? ' FOR UPDATE' : ''}`, [id]);
  return rows[0] || null;
}

async function assignContractTutor(client, id, tutorId) {
  const { rows } = await client.query(
    'UPDATE contracts SET tutor_id = $2, updated_at = now() WHERE id = $1 RETURNING *', [id, tutorId],
  );
  return rows[0] || null;
}

async function changeContractStatus(client, id, status) {
  const { rows } = await client.query(
    'UPDATE contracts SET status = $2, updated_at = now() WHERE id = $1 RETURNING *', [id, status],
  );
  return rows[0] || null;
}

async function getContractStudents(client, contractId) {
  const { rows } = await client.query(
    'SELECT student_id FROM contract_students WHERE contract_id = $1 ORDER BY student_id', [contractId],
  );
  return rows.map((row) => row.student_id);
}

async function getContractSubjects(client, contractId) {
  const { rows } = await client.query(
    'SELECT subject_id FROM contract_subjects WHERE contract_id = $1 ORDER BY subject_id', [contractId],
  );
  return rows.map((row) => row.subject_id);
}

async function getContractHistories(client, contractId) {
  const { rows } = await client.query(
    'SELECT * FROM contract_status_histories WHERE contract_id = $1 ORDER BY changed_at DESC, id DESC', [contractId],
  );
  return rows;
}

async function getTrialEvaluation(client, contractId) {
  const { rows } = await client.query('SELECT * FROM trial_evaluations WHERE contract_id = $1', [contractId]);
  return rows[0] || null;
}

async function updateContract(client, id, changes) {
  const allowed = ['tutor_id', 'price_per_session', 'custom_price_reason'];
  const fields = [];
  const values = [id];
  for (const key of allowed) {
    if (changes[key] === undefined) continue;
    values.push(changes[key]);
    fields.push(`${key} = $${values.length}`);
  }
  fields.push('updated_at = now()');
  const { rows } = await client.query(`UPDATE contracts SET ${fields.join(', ')} WHERE id = $1 RETURNING *`, values);
  return rows[0] || null;
}

async function cancelContract(client, id, reason) {
  const { rows } = await client.query(
    `UPDATE contracts SET status = 'cancelled', cancel_reason = $2, updated_at = now()
      WHERE id = $1 RETURNING *`, [id, reason],
  );
  return rows[0] || null;
}

module.exports = {
  nextContractCode, findLead, findTrial, insertContract, insertContractStudents,
  insertContractSubjects, insertStatusHistory, insertLeadStatusActivity, updateLeadToConverted,
  listContracts, getContract, getContractStudents, getContractSubjects, getContractHistories,
  getTrialEvaluation, updateContract, cancelContract, assignContractTutor, changeContractStatus,
};
