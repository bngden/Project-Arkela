'use strict';
exports.download = async (c, t, id) =>
  (
    await c.query("SELECT id,tutor_id,slip_pdf_key FROM payrolls WHERE tenant_id=$1 AND id=$2 AND status IN ('approved','transferred')", [
      t,
      id,
    ])
  ).rows[0];

exports.earnings = (c, args) =>
  c.query(
    `SELECT count(*) AS total_sessions,coalesce(sum(fee_amount),0) AS base_amount,coalesce(sum(transport_amount),0) AS transport_amount,coalesce(sum(fee_amount+transport_amount),0) AS total_amount FROM payroll_items WHERE tenant_id=$1 AND tutor_id=$2 AND status='pending'`,
    args,
  );
exports.payslips = (c, args, cursor, limit) =>
  c.query(
    `WITH own AS (SELECT r.id,r.status,r.total_sessions,r.total_amount,p.period_start,p.period_end FROM payrolls r JOIN payroll_periods p ON r.period_id=p.id AND r.tenant_id=p.tenant_id WHERE r.tenant_id=$1 AND r.tutor_id=$2 AND r.status IN ('approved','transferred'))
SELECT * FROM own WHERE $3::uuid IS NULL OR period_start<(SELECT period_start FROM own WHERE id=$3) ORDER BY period_start DESC LIMIT $4`,
    [...args, cursor, limit + 1],
  );
