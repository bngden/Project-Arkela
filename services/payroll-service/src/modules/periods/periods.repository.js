'use strict';

const first = async (c, sql, args) => (await c.query(sql, args)).rows[0];
exports.list = (c, args) =>
  c.query(
    `SELECT p.*,count(r.id) AS tutors,coalesce(sum(r.total_amount),0) AS total_amount FROM payroll_periods p
LEFT JOIN payrolls r ON r.period_id=p.id AND r.tenant_id=p.tenant_id WHERE p.tenant_id=$1 AND ($2::uuid IS NULL OR p.period_start<(SELECT period_start FROM payroll_periods WHERE tenant_id=$1 AND id=$2)) GROUP BY p.id ORDER BY p.period_start DESC LIMIT $3`,
    args,
  );
exports.lock = (c, t, id) => first(c, 'SELECT * FROM payroll_periods WHERE tenant_id=$1 AND id=$2 FOR UPDATE', [t, id]);
exports.forPayroll = (c, t, id) =>
  first(
    c,
    'SELECT p.* FROM payroll_periods p JOIN payrolls r ON r.period_id=p.id AND p.tenant_id=r.tenant_id WHERE p.tenant_id=$1 AND r.id=$2 FOR UPDATE OF p',
    [t, id],
  );
exports.summary = async (c, p) =>
  (await c.query('SELECT * FROM payrolls WHERE tenant_id=$1 AND period_id=$2 ORDER BY tutor_id', [p.tenant_id, p.id])).rows;
exports.collect = async (c, p) => {
  const args = [p.tenant_id, p.id];
  await c.query(
    `WITH locked AS (SELECT i.* FROM payroll_items i JOIN payroll_periods p ON p.tenant_id=i.tenant_id AND p.id=$2
WHERE i.tenant_id=$1 AND i.status='pending' AND i.session_starts_at < p.period_end+1 ORDER BY i.id FOR UPDATE OF i),
totals AS (INSERT INTO payrolls(tenant_id,period_id,tutor_id,total_sessions,base_amount,transport_amount,total_amount)
SELECT $1,$2,tutor_id,count(*),sum(fee_amount),sum(transport_amount),sum(fee_amount+transport_amount) FROM locked GROUP BY tutor_id
ON CONFLICT(period_id,tutor_id) DO UPDATE SET total_sessions=payrolls.total_sessions+excluded.total_sessions,
base_amount=payrolls.base_amount+excluded.base_amount,transport_amount=payrolls.transport_amount+excluded.transport_amount,
total_amount=payrolls.total_amount+excluded.total_amount RETURNING id,tutor_id)
UPDATE payroll_items i SET status='included',payroll_id=t.id FROM totals t JOIN locked l ON t.tutor_id=l.tutor_id WHERE i.id=l.id AND i.tenant_id=$1`,
    args,
  );
  await c.query('UPDATE payroll_periods SET closed_at=now() WHERE tenant_id=$1 AND id=$2', args);
};
exports.adjust = async (c, p, id, b, user) => {
  await c.query('INSERT INTO payroll_adjustments(tenant_id,payroll_id,type,amount,reason,created_by) VALUES($1,$2,$3,$4,$5,$6)', [
    p.tenant_id,
    id,
    b.type,
    b.amount,
    b.reason,
    user,
  ]);
  return first(
    c,
    `UPDATE payrolls SET bonus_amount=bonus_amount+$3,deduction_amount=deduction_amount+$4,total_amount=total_amount+$3-$4 WHERE tenant_id=$1 AND id=$2 RETURNING *`,
    [p.tenant_id, id, b.type === 'bonus' ? b.amount : 0, b.type === 'deduction' ? b.amount : 0],
  );
};
exports.advance = async (c, p, user, status) => {
  const args = [p.tenant_id, p.id, status];
  await c.query(
    `UPDATE payroll_periods SET status=$3::varchar,approved_by=coalesce(approved_by,$4),approved_at=coalesce(approved_at,now()) WHERE tenant_id=$1 AND id=$2`,
    [...args, user],
  );
  await c.query(
    `UPDATE payrolls SET status=$3::varchar,transferred_at=CASE WHEN $3::varchar='transferred' THEN now() END WHERE tenant_id=$1 AND period_id=$2`,
    args,
  );
};
exports.current = (c, t, day, zone) =>
  first(
    c,
    `WITH dates AS (SELECT (now() AT TIME ZONE $3)::date AS today,date_trunc('month',now() AT TIME ZONE $3)::date AS m)
INSERT INTO payroll_periods(tenant_id,period_start,period_end)
SELECT $1,least((m-interval '1 month')::date+$2::int,m),today FROM dates WHERE today=least(m+$2::int-1,(m+interval '1 month')::date-1)
ON CONFLICT(tenant_id,period_start) DO UPDATE SET period_end=payroll_periods.period_end RETURNING *`,
    [t, day, zone],
  );
