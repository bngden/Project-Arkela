'use strict';

const { randomUUID } = require('node:crypto');
const { EVENTS } = require('@arkela/contracts');
const { enqueueEvent, randomToken, sha256 } = require('@arkela/common');

module.exports = async ({ db, logger }) => {
  if (new Date().getUTCDate() !== 1) return;
  const { rows: contracts } = await db.withSystem((c) =>
    c.query(
      "SELECT DISTINCT tenant_id,contract_id,branch_id,branch_code,family_id,quota_total,price_per_session,status FROM billing_contracts WHERE status='active' AND is_trial=false",
    ),
  );
  for (const contract of contracts) {
    await db.withTenant(contract.tenant_id, async (c) => {
      try {
        const monthKey = new Date().toISOString().slice(0, 7);
        const exists = await c.query(
          "SELECT id FROM invoices WHERE tenant_id=$1 AND contract_id=$2 AND monthly_key=$3 LIMIT 1",
          [contract.tenant_id, contract.contract_id, monthKey],
        );
        if (exists.rows.length) return;
        const subtotal = BigInt(contract.quota_total) * BigInt(contract.price_per_session);
        const seq = await c.query(
          `INSERT INTO document_sequences(tenant_id,kind,branch_code,yyyymm,last_number)
           VALUES($1,'INV',$2,to_char(now(),'YYYYMM'),1)
           ON CONFLICT(tenant_id,kind,branch_code,yyyymm)
           DO UPDATE SET last_number=document_sequences.last_number+1
           RETURNING last_number`,
          [contract.tenant_id, contract.branch_code],
        );
        const number =
          'INV/' +
          contract.branch_code +
          '/' +
          new Date().toISOString().slice(0, 4) +
          '/' +
          String(new Date().toISOString().slice(5, 7)) +
          '/' +
          String(seq.rows[0].last_number).padStart(5, '0');
        const invoice = await c.query(
          `INSERT INTO invoices(id,tenant_id,branch_id,number,family_id,contract_id,trigger,status,issue_date,due_date,subtotal,total,paid_total,quota_sessions,pay_token_hash,monthly_key,created_by)
           VALUES($1,$2,$3,$4,$5,$6,'monthly','issued',current_date,current_date+7,$7,$7,0,$8,$9,$10,NULL)
           RETURNING *`,
          [
            randomUUID(),
            contract.tenant_id,
            contract.branch_id,
            number,
            contract.family_id,
            contract.contract_id,
            subtotal.toString(),
            contract.quota_total,
            sha256(randomToken()),
            monthKey,
          ],
        );
        const i = invoice.rows[0];
        await c.query(
          `INSERT INTO invoice_items(tenant_id,invoice_id,type,description,quantity,unit_price,amount)
           VALUES($1,$2,'package','Tagihan bulanan',$3,$4,$5)`,
          [contract.tenant_id, i.id, contract.quota_total, contract.price_per_session, subtotal.toString()],
        );
        await enqueueEvent(c, {
          producer: 'billing',
          tenantId: contract.tenant_id,
          type: EVENTS.INVOICE_ISSUED,
          data: {
            invoice_id: i.id,
            number,
            family_id: contract.family_id,
            contract_id: contract.contract_id,
            total: Number(subtotal),
            due_date: i.due_date,
            pay_url: '/pay/' + sha256(randomToken()),
          },
        });
      } catch (err) {
        logger.warn({ contract_id: contract.contract_id, error: err.message }, 'Invoice bulanan gagal dibuat');
      }
    });
  }
};
