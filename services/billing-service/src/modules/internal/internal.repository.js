'use strict';

exports.revenue = (c, args) =>
  c.query(
    `SELECT i.branch_id,sum(coalesce(p.amount,0)) AS revenue,
sum(CASE WHEN $3::text IS NULL OR to_char(i.issue_date,'YYYY-MM')=$3 THEN i.total-i.paid_total ELSE 0 END) AS outstanding,
count(*) FILTER(WHERE i.due_date<current_date AND i.total>i.paid_total AND ($3 IS NULL OR to_char(i.due_date,'YYYY-MM')=$3)) AS overdue
FROM invoices i LEFT JOIN LATERAL (SELECT sum(amount) AS amount FROM payments WHERE tenant_id=$1 AND invoice_id=i.id AND ($3::text IS NULL OR to_char(paid_at,'YYYY-MM')=$3)) p ON true
WHERE i.tenant_id=$1 AND ($2::uuid IS NULL OR i.branch_id=$2) AND i.status NOT IN ('draft','void') GROUP BY i.branch_id`,
    args,
  );
exports.quota = (c, args) =>
  c.query(
    `SELECT b.branch_id,count(DISTINCT q.student_id) AS critical_students FROM billing_contracts b JOIN quota_balances q USING(tenant_id,contract_id) WHERE b.tenant_id=$1 AND ($2::uuid IS NULL OR b.branch_id=$2) AND q.balance<=2 AND b.status<>'cancelled' GROUP BY b.branch_id`,
    args.slice(0, 2),
  );
exports.lock = async (c, args) =>
  (
    await c.query(
      'SELECT contract_id FROM billing_contracts WHERE tenant_id=$1 AND contract_id=$2 AND $3::uuid=ANY(student_ids) FOR UPDATE',
      args,
    )
  ).rows[0];
exports.imported = async (c, args) =>
  (await c.query("SELECT * FROM quota_ledgers WHERE tenant_id=$1 AND contract_id=$2 AND student_id=$3 AND reason='migration'", args))
    .rows[0];
