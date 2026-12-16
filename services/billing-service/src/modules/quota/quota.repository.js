'use strict';

exports.key = (t, b) => [t, b.contract_id, b.student_id];
exports.find = async (c, args) =>
  (
    await c.query(
      'SELECT family_id,branch_id FROM billing_contracts WHERE tenant_id=$1 AND contract_id=$2 AND $3::uuid=ANY(student_ids)',
      args,
    )
  ).rows[0];
exports.read = async (c, args) => {
  const { rows } = await c.query(
    'SELECT delta,balance_after,reason,ref_type,ref_id,created_at FROM quota_ledgers WHERE tenant_id=$1 AND contract_id=$2 AND student_id=$3 ORDER BY created_at DESC,id DESC',
    args,
  );
  return { balance: rows.reduce((n, r) => n + r.delta, 0), entries: rows };
};
