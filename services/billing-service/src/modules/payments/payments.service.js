'use strict';

const repo = require('./payments.repository');
const { errors } = require('@arkela/common');

const invoices = require('../invoices/invoices.repository');
const { authorize, access } = require('../invoices/invoices.service');
const midtrans = require('../../integrations/midtrans');
const { enqueueEvent, sha256 } = require('@arkela/common');
const { EVENTS, assertTransition } = require('@arkela/contracts');

async function settle(c, i, b, verifiedBy, tx) {
  const amount = BigInt(b.amount);
  const remaining = BigInt(i.total) - BigInt(i.paid_total);
  if (amount <= 0n || amount > remaining) throw errors.badRequest('Nominal pembayaran tidak sesuai');
  const status = amount === remaining ? 'paid' : 'partially_paid';
  if (i.status !== status) assertTransition('invoice', i.status, status);
  const method = tx ? 'midtrans' : 'manual_transfer';
  const payment = await repo.record(c, i, b, verifiedBy, tx, method, status);
  const publish = (type, data) => enqueueEvent(c, { producer: 'billing', tenantId: i.tenant_id, type, data });
  await publish(EVENTS.PAYMENT_RECEIVED, { payment_id: payment.id, invoice_id: i.id, amount: Number(amount), method });
  if (status === 'paid') {
    const number = await invoices.number(c, i.tenant_id, i.number.split('/')[1], 'KW');
    const receipt = await repo.receipt(c, i.tenant_id, payment.id, number);
    const students = i.contract_id ? (await invoices.contract(c, i.tenant_id, i)).student_ids : [];
    if (i.quota_sessions) for (const student of [...new Set(students)].sort()) await repo.credit(c, i, student);
    await publish(EVENTS.INVOICE_PAID, {
      invoice_id: i.id,
      number: i.number,
      family_id: i.family_id,
      contract_id: i.contract_id,
      student_ids: students,
      quota_added: i.quota_sessions,
      receipt_id: receipt.id,
    });
    payment.receipt = receipt;
  }
  return payment;
}
function payable(i) {
  if (!i || !['issued', 'partially_paid', 'overdue'].includes(i.status)) throw errors.notFound('Tagihan aktif');
}
exports.manual = ({ db }, req) =>
  db.withTenant(req.tenantId, async (c) => {
    const i = await invoices.find(c, req.tenantId, req.valid.params.id);
    payable(i);
    access(req, i.branch_id);
    if (await repo.pending(c, i)) throw errors.conflict('Transaksi Midtrans masih aktif');
    return settle(c, i, req.valid.body, req.auth.userId);
  });
async function snap(c, i) {
  const active = await repo.pending(c, i);
  if (active) return active;
  const gross_amount = Number(BigInt(i.total) - BigInt(i.paid_total));
  if (!Number.isSafeInteger(gross_amount) || gross_amount <= 0) throw errors.badRequest('Nominal tidak valid');
  const order_id = i.id + '-' + (await repo.attempt(c, i));
  const { token, redirect_url } = await midtrans.createSnapTransaction({ order_id, gross_amount });
  if (!token || !redirect_url || !/^https:\/\/app\.(sandbox\.)?midtrans\.com\//.test(redirect_url)) throw errors.of('SERVICE_UNAVAILABLE');
  return repo.save(c, i, order_id, gross_amount, token, redirect_url);
}
exports.intent = (deps, req) =>
  deps.db.withTenant(req.tenantId, async (c) => {
    const i = await invoices.find(c, req.tenantId, req.valid.params.id);
    payable(i);
    await authorize(deps, req, i.family_id);
    return snap(c, i);
  });
exports.pay = ({ db }, req) => {
  if (!req.tenantId) throw errors.notFound('Tagihan');
  return db.withTenant(req.tenantId, async (c) => {
    const i = await repo.byToken(c, req.tenantId, sha256(req.valid.params.token));
    payable(i);
    return snap(c, i);
  });
};
exports.reconcile = async (db, t, id) => {
  const result = await midtrans.getStatus(id);
  if (result.order_id !== id) throw errors.conflict('ID transaksi berbeda');
  return db.withTenant(t, async (c) => {
    const i = await invoices.find(c, t, id.split('-').slice(0, 5).join('-'));
    if (!i) return;
    const tx = await repo.pending(c, i);
    if (!tx || tx.order_id !== id) return;
    if (!/^\d+(\.00)?$/.test(result.gross_amount) || BigInt(String(result.gross_amount).split('.')[0]) !== BigInt(tx.gross_amount))
      throw errors.conflict('Nominal berbeda');
    const status = result.transaction_status;
    if (status === 'settlement' || (status === 'capture' && result.fraud_status === 'accept')) {
      payable(i);
      await settle(c, i, { amount: tx.gross_amount, paid_at: new Date() }, null, tx.id);
    } else if (!['expire', 'cancel', 'deny', 'failure'].includes(status)) return;
    await repo.finish(c, t, id, status, result);
  });
};
exports.webhook = async ({ db }, req) => {
  const b = req.valid.body;
  const valid = midtrans.verifySignature(b);
  await repo.log(db, req.body, valid);
  if (!valid) throw errors.of('INVALID_SIGNATURE');
  const order = await repo.lookup(db, b.order_id);
  if (order) await exports.reconcile(db, order.tenant_id, b.order_id);
  return { ok: true };
};
