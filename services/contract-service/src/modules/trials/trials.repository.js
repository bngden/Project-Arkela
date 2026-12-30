'use strict';

async function findLead(client, leadId, { forUpdate = false } = {}) {
  const { rows } = await client.query(`SELECT * FROM leads WHERE id = $1${forUpdate ? ' FOR UPDATE' : ''}`, [leadId]);
  return rows[0] || null;
}

async function insertTrialContract(client, trial) {
  const { rows } = await client.query(
    `INSERT INTO contracts (
       id, tenant_id, branch_id, code, lead_id, family_id, package_id, tutor_id,
       is_trial, mode, family_address_id, room_id, meeting_url, session_duration_min,
       price_per_session, tutor_fee_per_session, transport_fee, transport_billing,
       registration_fee, quota_total, schedule_type, schedule, status, start_date, created_by
     ) VALUES (
       $1, $2, $3, $4, $5, $6, $7, $8, true, $9, $10, $11, $12, $13,
       $14, $15, $16, $17, $18, 1, 'fixed', $19::jsonb, 'active', $20, $21
     ) RETURNING *`,
    [trial.id, trial.tenant_id, trial.branch_id, trial.code, trial.lead_id, trial.family_id,
      trial.package_id, trial.tutor_id, trial.mode, trial.family_address_id, trial.room_id,
      trial.meeting_url, trial.session_duration_min, trial.price_per_session,
      trial.tutor_fee_per_session, trial.transport_fee, trial.transport_billing,
      trial.registration_fee, JSON.stringify(trial.schedule), trial.start_date, trial.created_by],
  );
  return rows[0];
}

async function insertContractStudents(client, contractId, tenantId, studentIds) {
  for (const studentId of studentIds) {
    await client.query(
      'INSERT INTO contract_students (contract_id, student_id, tenant_id) VALUES ($1, $2, $3)',
      [contractId, studentId, tenantId],
    );
  }
}

async function insertContractSubjects(client, contractId, tenantId, subjectIds) {
  for (const subjectId of subjectIds) {
    await client.query(
      'INSERT INTO contract_subjects (contract_id, subject_id, tenant_id) VALUES ($1, $2, $3)',
      [contractId, subjectId, tenantId],
    );
  }
}

async function updateLeadForTrial(client, leadId, familyId) {
  const { rows } = await client.query(
    `UPDATE leads SET status = 'trial', family_id = $2, last_status_changed_at = now()
      WHERE id = $1 RETURNING *`,
    [leadId, familyId],
  );
  return rows[0] || null;
}

async function insertLeadTrialActivity(client, { id, leadId, contractCode, createdBy }) {
  await client.query(
    `INSERT INTO lead_activities (id, tenant_id, lead_id, type, note, created_by)
     VALUES ($1, current_setting('app.current_tenant')::uuid, $2, 'trial', $3, $4)`,
    [id, leadId, `Trial dijadwalkan dengan kode ${contractCode}.`, createdBy],
  );
}

async function insertStatusHistory(client, { id, tenantId, contractId, toStatus, changedBy }) {
  await client.query(
    `INSERT INTO contract_status_histories (id, tenant_id, contract_id, from_status, to_status, reason, changed_by)
     VALUES ($1, $2, $3, NULL, $4, 'Kontrak trial dibuat.', $5)`,
    [id, tenantId, contractId, toStatus, changedBy],
  );
}

async function findTrial(client, id, { forUpdate = false } = {}) {
  const { rows } = await client.query(
    `SELECT c.*, l.status AS lead_status, l.family_id AS lead_family_id, l.branch_id AS lead_branch_id
       FROM contracts c JOIN leads l ON l.id = c.lead_id
      WHERE c.id = $1 AND c.is_trial = true${forUpdate ? ' FOR UPDATE OF c, l' : ''}`,
    [id],
  );
  return rows[0] || null;
}

async function findEvaluation(client, contractId) {
  const { rows } = await client.query('SELECT id FROM trial_evaluations WHERE contract_id = $1 LIMIT 1', [contractId]);
  return rows[0] || null;
}

async function getTrialStudentIds(client, contractId) {
  const { rows } = await client.query('SELECT student_id FROM contract_students WHERE contract_id = $1 ORDER BY student_id', [contractId]);
  return rows.map((row) => row.student_id);
}

async function insertEvaluation(client, evaluation) {
  const { rows } = await client.query(
    `INSERT INTO trial_evaluations (
       id, tenant_id, contract_id, initial_ability, main_needs,
       recommended_package_id, recommended_frequency, created_by
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [evaluation.id, evaluation.tenant_id, evaluation.contract_id, evaluation.initial_ability,
      evaluation.main_needs, evaluation.recommended_package_id, evaluation.recommended_frequency,
      evaluation.created_by],
  );
  return rows[0];
}

async function updateLeadAfterEvaluation(client, leadId, status, lostReason) {
  const { rows } = await client.query(
    `UPDATE leads SET status = $2, lost_reason = $3, last_status_changed_at = now()
      WHERE id = $1 RETURNING *`,
    [leadId, status, status === 'lost' ? lostReason : null],
  );
  return rows[0] || null;
}

async function insertLeadStatusActivity(client, { id, leadId, from, to, createdBy }) {
  await client.query(
    `INSERT INTO lead_activities (id, tenant_id, lead_id, type, note, created_by)
     VALUES ($1, current_setting('app.current_tenant')::uuid, $2, 'status_change', $3, $4)`,
    [id, leadId, `${from} -> ${to}`, createdBy],
  );
}

async function listTrials(client, { branchIds }) {
  const { rows } = await client.query(
    `SELECT c.id, c.code, c.branch_id, c.family_id, c.tutor_id, c.mode, c.status, c.start_date, c.schedule,
            c.tutor_fee_per_session, l.parent_name, l.student_name, l.subjects_text,
            (e.id IS NOT NULL) AS evaluated, e.initial_ability
       FROM contracts c
       LEFT JOIN leads l ON l.id = c.lead_id
       LEFT JOIN trial_evaluations e ON e.contract_id = c.id
      WHERE c.is_trial = true AND ($1::uuid[] IS NULL OR c.branch_id = ANY($1::uuid[]))
      ORDER BY c.start_date DESC, c.code DESC LIMIT 200`, [branchIds],
  );
  return rows;
}

module.exports = {
  listTrials,
  findLead, insertTrialContract, insertContractStudents, insertContractSubjects,
  updateLeadForTrial, insertLeadTrialActivity, insertStatusHistory, findTrial,
  findEvaluation, getTrialStudentIds, insertEvaluation, updateLeadAfterEvaluation,
  insertLeadStatusActivity,
};
