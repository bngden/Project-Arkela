'use strict';

async function findContract(client, id) {
  // start_date/end_date dikirim sebagai 'YYYY-MM-DD'; bila dibiarkan bertipe date, JSON menggesernya ke UTC.
  const { rows } = await client.query(
    `SELECT *, to_char(start_date, 'YYYY-MM-DD') AS start_date, to_char(end_date, 'YYYY-MM-DD') AS end_date
       FROM contracts WHERE id = $1`, [id],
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

async function getStatusHistory(client, contractId) {
  const { rows } = await client.query(
    'SELECT * FROM contract_status_histories WHERE contract_id = $1 ORDER BY changed_at DESC, id DESC', [contractId],
  );
  return rows;
}

async function getTrialEvaluation(client, contractId) {
  const { rows } = await client.query('SELECT * FROM trial_evaluations WHERE contract_id = $1', [contractId]);
  return rows[0] || null;
}

async function getLeadStats(client, { start_date: startDate, end_date: endDate, branch_id: branchId }) {
  const { rows } = await client.query(
    `SELECT to_char(date_trunc('month', l.created_at), 'YYYY-MM') AS month,
            l.source,
            COUNT(DISTINCT l.id)::int AS lead_count,
            COUNT(DISTINCT c.id) FILTER (WHERE c.is_trial = true)::int AS trial_count,
            COUNT(DISTINCT l.id) FILTER (WHERE l.status = 'converted')::int AS converted_count
       FROM leads l
       LEFT JOIN contracts c ON c.lead_id = l.id AND c.tenant_id = l.tenant_id
        AND c.created_at >= $1::date AND c.created_at < ($2::date + INTERVAL '1 day')
      WHERE l.created_at >= $1::date AND l.created_at < ($2::date + INTERVAL '1 day')
        AND ($3::uuid IS NULL OR l.branch_id = $3)
      GROUP BY date_trunc('month', l.created_at), l.source
      ORDER BY date_trunc('month', l.created_at), l.source`,
    [startDate, endDate, branchId || null],
  );
  return rows.map((row) => ({
    month: row.month,
    source: row.source,
    lead_count: Number(row.lead_count),
    trial_count: Number(row.trial_count),
    converted_count: Number(row.converted_count),
    conversion_rate: Number(row.lead_count) === 0
      ? 0
      : Number((Number(row.converted_count) / Number(row.lead_count)).toFixed(4)),
  }));
}

module.exports = {
  findContract, getContractStudents, getContractSubjects, getStatusHistory, getTrialEvaluation, getLeadStats,
};
