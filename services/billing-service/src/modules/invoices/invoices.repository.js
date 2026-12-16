'use strict';

const { errors } = require('@arkela/common');
const first = async (c, sql, args) => (await c.query(sql, args)).rows[0];
exports.contract = async (c, t, b) => {
  const row = await first(c, 'SELECT * FROM billing_contracts WHERE tenant_id=$1 AND contract_id=$2 AND branch_id=$3 AND family_id=$4', [
    t,
    b.contract_id,
    b.branch_id,
    b.family_id,
  ]);
  if (!row) throw errors.notFound('Kontrak');
  return row;
};
exports.list = (c, args) =>
  c.query(
    `WITH visible AS (SELECT id,number,branch_id,family_id,status,total,paid_total,due_date,created_at FROM invoices
WHERE tenant_id=$1 AND ($2::uuid[] IS NULL OR branch_id=ANY($2)) AND ($3::uuid IS NULL OR family_id=$3) AND (NOT $6 OR status<>'draft'))
SELECT * FROM visible WHERE $4::uuid IS NULL OR (created_at,id)<(SELECT created_at,id FROM visible WHERE id=$4) ORDER BY created_at DESC,id DESC LIMIT $5`,
    args,
  );
exports.find = (c, t, id) => first(c, 'SELECT * FROM invoices WHERE tenant_id=$1 AND id=$2 FOR UPDATE', [t, id]);
exports.create = (c, args) =>
  first(
    c,
    `INSERT INTO invoices(tenant_id,branch_id,family_id,contract_id,due_date,quota_sessions,created_by,trigger) VALUES($1,$2,$3,$4,$5,$6,$7,'manual') RETURNING *`,
    args,
  );
exports.detail = async (c, i) => {
  const args = [i.tenant_id, i.id];
  const items = (await c.query('SELECT * FROM invoice_items WHERE tenant_id=$1 AND invoice_id=$2', args)).rows;
  const payments = (
    await c.query(
      'SELECT p.id,p.amount,p.paid_at,p.method,r.id AS receipt_id,r.number AS receipt_number,r.pdf_key FROM payments p LEFT JOIN receipts r ON r.payment_id=p.id AND r.tenant_id=p.tenant_id WHERE p.tenant_id=$1 AND p.invoice_id=$2',
      args,
    )
  ).rows;
  return { ...i, items, payments };
};
exports.item = async (c, i, b, amount) => {
  await c.query(
    'INSERT INTO invoice_items(tenant_id,invoice_id,type,description,quantity,unit_price,amount) VALUES($1,$2,$3,$4,$5,$6,$7)',
    [i.tenant_id, i.id, b.type, b.description, b.quantity, b.unit_price, String(amount)],
  );
  return first(
    c,
    `UPDATE invoices SET subtotal=subtotal+greatest($3::bigint,0),discount_total=discount_total-least($3::bigint,0),total=total+$3,updated_at=now() WHERE tenant_id=$1 AND id=$2 RETURNING *`,
    [i.tenant_id, i.id, String(amount)],
  );
};
exports.number = async (c, t, code, kind) => {
  const row = await first(
    c,
    `INSERT INTO document_sequences(tenant_id,kind,branch_code,yyyymm,last_number) VALUES($1,$2,$3,to_char(current_date,'YYYYMM'),1)
ON CONFLICT(tenant_id,kind,branch_code,yyyymm) DO UPDATE SET last_number=document_sequences.last_number+1 RETURNING yyyymm,last_number`,
    [t, kind, code],
  );
  return [kind, code, row.yyyymm.slice(0, 4), row.yyyymm.slice(4), String(row.last_number).padStart(5, '0')].join('/');
};
exports.issue = (c, i, n, h) =>
  first(
    c,
    `UPDATE invoices SET status='issued',issue_date=current_date,number=$3,pay_token_hash=$4,updated_at=now() WHERE tenant_id=$1 AND id=$2 RETURNING id,number,status,due_date::text,total`,
    [i.tenant_id, i.id, n, h],
  );
exports.cancel = (c, i, reason) =>
  first(
    c,
    `UPDATE invoices SET status='void',void_reason=$3,pay_token_hash=null,updated_at=now() WHERE tenant_id=$1 AND id=$2 RETURNING id,number,status`,
    [i.tenant_id, i.id, reason],
  );
