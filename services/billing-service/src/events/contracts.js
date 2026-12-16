'use strict';

const { errors, enqueueEvent } = require('@arkela/common');
const { EVENTS, assertTransition } = require('@arkela/contracts');
const invoices = require('../modules/invoices/invoices.repository');
const { issueDraft } = require('../modules/invoices/invoices.service');
const { pending } = require('../modules/payments/payments.repository');

async function generate(c, b, trigger) {
  const lines = [['package', 'Paket belajar', b.price_per_session, b.quota_total]];
  if (trigger === 'registration') lines.push(['registration', 'Pendaftaran', b.registration_fee, 1]);
  if (b.mode === 'home_visit' && ['both', 'charge_parent'].includes(b.transport_billing))
    lines.push(['transport', 'Transport', b.transport_fee, b.quota_total]);
  const items = lines.filter(([, , price, qty]) => BigInt(price) > 0n && qty > 0);
  if (!items.length) return;
  let i = (
    await c.query(
      `INSERT INTO invoices(tenant_id,branch_id,family_id,contract_id,due_date,quota_sessions,trigger)
VALUES($1,$2,$3,$4,current_date+7,$5,$6) RETURNING *`,
      [b.tenant_id, b.branch_id, b.family_id, b.contract_id, b.quota_total, trigger],
    )
  ).rows[0];
  for (const [type, description, unit_price, quantity] of items)
    i = await invoices.item(c, i, { type, description, unit_price, quantity }, BigInt(unit_price) * BigInt(quantity));
  return issueDraft(c, i, {});
}

exports.created = async ({ tenant_id: t, data: d }, { client: c }) => {
  const { rows } = await c.query(
    `INSERT INTO billing_contracts(tenant_id,contract_id,branch_id,branch_code,family_id,student_ids,mode,is_trial,price_per_session,transport_fee,transport_billing,registration_fee,quota_total,status)
VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) ON CONFLICT(contract_id) DO NOTHING RETURNING *`,
    [
      t,
      d.contract_id,
      d.branch_id,
      d.branch_code,
      d.family_id,
      d.student_ids,
      d.mode,
      d.is_trial,
      d.price_per_session,
      d.transport_fee,
      d.transport_billing,
      d.registration_fee,
      d.quota_total,
      d.status,
    ],
  );
  if (rows.length) await generate(c, rows[0], 'registration');
};
exports.updated = async ({ tenant_id: t, data: { contract_id, changes: b } }, { client: c }) => {
  await c.query(
    `UPDATE billing_contracts SET price_per_session=coalesce($3,price_per_session),transport_fee=coalesce($4,transport_fee),
transport_billing=coalesce($5,transport_billing),quota_total=coalesce($6,quota_total),mode=coalesce($7,mode),updated_at=now()
WHERE tenant_id=$1 AND contract_id=$2`,
    [t, contract_id, b.price_per_session, b.transport_fee, b.transport_billing, b.quota_total, b.mode],
  );
};
exports.cancelled = async ({ tenant_id: t, data: d }, { client: c }) => {
  const args = [t, d.contract_id];
  await c.query("UPDATE billing_contracts SET status='cancelled',updated_at=now() WHERE tenant_id=$1 AND contract_id=$2", args);
  const { rows } = await c.query(
    "SELECT * FROM invoices WHERE tenant_id=$1 AND contract_id=$2 AND paid_total=0 AND status IN ('draft','issued','overdue') FOR UPDATE",
    args,
  );
  for (const i of rows) {
    if (await pending(c, i)) throw errors.conflict('Transaksi aktif');
    assertTransition('invoice', i.status, 'void');
    await invoices.cancel(c, i, d.reason);
  }
};

exports.adjust = async (c, t, contract, student, delta, reason, refType, ref, note, user) => {
  const args = [t, contract, student, delta];
  const balance = (
    await c.query(
      `INSERT INTO quota_balances(tenant_id,contract_id,student_id,balance) VALUES($1,$2,$3,$4)
ON CONFLICT(contract_id,student_id) DO UPDATE SET balance=quota_balances.balance+excluded.balance,updated_at=now() WHERE quota_balances.tenant_id=$1 RETURNING balance`,
      args,
    )
  ).rows[0].balance;
  return (
    await c.query(
      `INSERT INTO quota_ledgers(tenant_id,contract_id,student_id,delta,balance_after,reason,ref_type,ref_id,note,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [...args, balance, reason, refType, ref, note, user],
    )
  ).rows[0];
};
exports.session =
  ({ internal }) =>
  async ({ tenant_id: t, type, data: d }, { client: c }) => {
    const {
      rows: [b],
    } = await c.query('SELECT * FROM billing_contracts WHERE tenant_id=$1 AND contract_id=$2 FOR UPDATE', [t, d.contract_id]);
    if (!b) throw errors.notFound('Kontrak');
    const settings = await internal.get('tenant', '/internal/settings', { tenantId: t });
    const threshold = settings.quota_critical_threshold ?? 2;
    const publish = (type, data) => enqueueEvent(c, { producer: 'billing', tenantId: t, type, data });
    for (const student of [...new Set(b.student_ids)].sort()) {
      const key = [t, d.contract_id, student, d.session_id];
      const { rows: history } = await c.query(
        "SELECT reason FROM quota_ledgers WHERE tenant_id=$1 AND contract_id=$2 AND student_id=$3 AND ref_id=$4 AND ref_type='session'",
        key,
      );
      const has = (reason) => history.some((r) => r.reason === reason);
      let reason;
      if (type === EVENTS.SESSION_REPORTED) {
        if (has('session') || !d.students.some((s) => s.student_id === student && ['present', 'absent'].includes(s.attendance))) continue;
        reason = 'session';
      } else if (type === EVENTS.ATTENDANCE_DISPUTED) {
        if (!has('session') || has('dispute_reversal') || !d.student_ids.includes(student)) continue;
        reason = 'dispute_reversal';
      } else {
        if (d.decision !== 'approved' || !has('dispute_reversal') || has('adjustment')) continue;
        // Indeks unik sesi melarang entri kedua beralasan session.
        reason = 'adjustment';
      }
      const delta = reason === 'dispute_reversal' ? 1 : -1;
      const { balance_after: balance } = await exports.adjust(
        c,
        t,
        d.contract_id,
        student,
        delta,
        reason,
        'session',
        d.session_id,
        reason === 'adjustment' ? 'Sengketa disetujui' : null,
      );
      if (delta > 0 || b.status === 'cancelled') continue;
      const data = { contract_id: d.contract_id, student_id: student, balance };
      const outstanding = (
        await c.query(
          "SELECT id FROM invoices WHERE tenant_id=$1 AND contract_id=$2 AND trigger='quota_critical' AND status IN ('issued','overdue','partially_paid') LIMIT 1",
          [t, d.contract_id],
        )
      ).rows[0];
      if (balance === threshold) {
        if (!outstanding) await generate(c, b, 'quota_critical');
        await publish(EVENTS.QUOTA_CRITICAL, { ...data, threshold });
      }
      if (balance === (settings.hard_lock === false ? -2 : 0) && outstanding)
        await publish(EVENTS.QUOTA_EXHAUSTED, { ...data, unpaid_invoice_id: outstanding.id });
    }
  };
