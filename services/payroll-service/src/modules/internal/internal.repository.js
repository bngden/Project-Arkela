'use strict';

exports.payroll = (c, args) =>
  c.query(
    `SELECT branch_id,sum(fee_amount) AS fees,sum(transport_amount) AS transport,count(*) AS sessions FROM payroll_items WHERE tenant_id=$1 AND ($2::uuid IS NULL OR branch_id=$2) AND ($3::text IS NULL OR to_char(session_starts_at,'YYYY-MM')=$3) AND status='included' GROUP BY branch_id`,
    args,
  );
