'use strict';

const first = async (c, sql, args) => (await c.query(sql, args)).rows[0];
exports.record = async (c, i, b, user, tx, method, status) => {
  await c.query(
    `UPDATE invoices SET paid_total=paid_total+$3,status=$4::varchar,pay_token_hash=CASE WHEN $4::varchar='paid' THEN null ELSE pay_token_hash END,updated_at=now() WHERE tenant_id=$1 AND id=$2`,
    [i.tenant_id, i.id, b.amount, status],
  );
  return first(
    c,
    `INSERT INTO payments(tenant_id,invoice_id,amount,method,paid_at,verified_by,verified_at,payment_transaction_id,bank_name,proof_key)
VALUES($1,$2,$3,$4,$5,$6,now(),$7,$8,$9) RETURNING *`,
    [i.tenant_id, i.id, b.amount, method, b.paid_at, user, tx, b.bank_name, b.proof_key],
  );
};
exports.receipt = (c, t, p, n) => first(c, 'INSERT INTO receipts(tenant_id,payment_id,number) VALUES($1,$2,$3) RETURNING *', [t, p, n]);
exports.credit = (c, i, s) =>
  c.query(
    `WITH balance AS (
INSERT INTO quota_balances(tenant_id,contract_id,student_id,balance) VALUES($1,$2,$3,$4)
ON CONFLICT(contract_id,student_id) DO UPDATE SET balance=quota_balances.balance+excluded.balance,updated_at=now() WHERE quota_balances.tenant_id=$1 RETURNING balance)
INSERT INTO quota_ledgers(tenant_id,contract_id,student_id,delta,balance_after,reason,ref_type,ref_id)
SELECT $1,$2,$3,$4,balance,'purchase','invoice',$5 FROM balance`,
    [i.tenant_id, i.contract_id, s, i.quota_sessions, i.id],
  );
exports.pending = (c, i) =>
  first(
    c,
    "SELECT id,order_id,gross_amount,snap_token,redirect_url FROM payment_transactions WHERE tenant_id=$1 AND invoice_id=$2 AND status='pending'",
    [i.tenant_id, i.id],
  );
exports.attempt = async (c, i) =>
  (await first(c, 'SELECT count(*)+1 AS n FROM payment_transactions WHERE tenant_id=$1 AND invoice_id=$2', [i.tenant_id, i.id])).n;
exports.save = async (c, i, id, amount, token, url) => {
  await c.query('INSERT INTO midtrans_orders VALUES($1,$2)', [id, i.tenant_id]);
  return first(
    c,
    'INSERT INTO payment_transactions(tenant_id,invoice_id,order_id,gross_amount,snap_token,redirect_url) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,order_id,gross_amount,snap_token,redirect_url',
    [i.tenant_id, i.id, id, amount, token, url],
  );
};
exports.byToken = (c, t, h) => first(c, 'SELECT * FROM invoices WHERE tenant_id=$1 AND pay_token_hash=$2 FOR UPDATE', [t, h]);
exports.log = (db, b, v) =>
  db.query("INSERT INTO webhook_logs(provider,payload,signature_valid) VALUES('midtrans',$1,$2)", [JSON.stringify(b), v]);
exports.lookup = (db, id) => first(db, 'SELECT tenant_id FROM midtrans_orders WHERE order_id=$1', [id]);
exports.finish = (c, t, id, status, result) =>
  c.query('UPDATE payment_transactions SET status=$3,last_notification=$4,updated_at=now() WHERE tenant_id=$1 AND order_id=$2', [
    t,
    id,
    status,
    JSON.stringify(result),
  ]);
