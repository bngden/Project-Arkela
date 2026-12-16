'use strict';

const { errors } = require('@arkela/common');
async function snapshot(client, tenant, contract, at) {
  const { rows } = await client.query(
    `SELECT * FROM fee_snapshots WHERE tenant_id=$1 AND contract_id=$2 AND effective_from <= $3 ORDER BY effective_from DESC,created_at DESC LIMIT 1`,
    [tenant, contract, at],
  );
  if (!rows.length) throw errors.conflict('Tarif kontrak belum tersedia');
  return rows[0];
}
async function saveFee({ tenant_id, data, occurred_at }, { client }) {
  const at = data.effective_from || data.start_date || occurred_at;
  const fields = ['tutor_fee_per_session', 'transport_fee', 'transport_billing', 'mode'];
  if (data.changes && ![...fields, 'subject_ids'].some((k) => Object.hasOwn(data.changes, k))) return;
  const fee = data.changes ? { ...(await snapshot(client, tenant_id, data.contract_id, at)), ...data.changes } : data;
  await client.query(
    `INSERT INTO fee_snapshots(tenant_id,contract_id,effective_from,tutor_fee_per_session,transport_fee,transport_billing,mode,subject_ids) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
    [tenant_id, data.contract_id, at, ...fields.map((k) => fee[k]), fee.subject_ids || []],
  );
}
async function report({ tenant_id, data: d }, { client }) {
  const fee = await snapshot(client, tenant_id, d.contract_id, d.starts_at);
  const transport = d.mode === 'home_visit' && ['pay_tutor', 'both'].includes(fee.transport_billing) ? fee.transport_fee : 0;
  await client.query(
    `INSERT INTO payroll_items(tenant_id,tutor_id,session_id,contract_id,branch_id,session_starts_at,duration_min,fee_amount,transport_amount,subject_ids,student_ids)
VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT(session_id) DO NOTHING`,
    [
      tenant_id,
      d.tutor_id,
      d.session_id,
      d.contract_id,
      d.branch_id,
      d.starts_at,
      d.actual_duration_min,
      fee.tutor_fee_per_session,
      transport,
      fee.subject_ids,
      (d.students || []).map((s) => s.student_id),
    ],
  );
}
async function dispute({ tenant_id, data }, { client }) {
  const args = [tenant_id, data.session_id];
  if (data.decision !== 'approved') {
    const {
      rows: [period],
    } = await client.query(
      `SELECT p.* FROM payroll_periods p JOIN payrolls r ON r.period_id=p.id AND r.tenant_id=p.tenant_id JOIN payroll_items i ON i.payroll_id=r.id AND i.tenant_id=r.tenant_id WHERE p.tenant_id=$1 AND i.session_id=$2 FOR UPDATE OF p`,
      args,
    );
    if (period?.status === 'draft') {
      await client.query(
        `UPDATE payrolls r SET total_sessions=total_sessions-1,base_amount=base_amount-i.fee_amount,transport_amount=r.transport_amount-i.transport_amount,total_amount=total_amount-i.fee_amount-i.transport_amount FROM payroll_items i WHERE i.payroll_id=r.id AND r.tenant_id=$1 AND i.tenant_id=$1 AND i.session_id=$2`,
        args,
      );
      await client.query("UPDATE payroll_items SET payroll_id=null,status='pending' WHERE tenant_id=$1 AND session_id=$2", args);
    }
  }
  if (data.decision === 'cancelled') {
    await client.query('DELETE FROM payroll_items WHERE tenant_id=$1 AND session_id=$2 AND payroll_id IS NULL', args);
    return;
  }
  await client.query('UPDATE payroll_items SET status=$3 WHERE tenant_id=$1 AND session_id=$2 AND payroll_id IS NULL AND status=$4', [
    ...args,
    ...(data.decision ? ['pending', 'on_hold'] : ['on_hold', 'pending']),
  ]);
}
module.exports = { saveFee, report, dispute };
