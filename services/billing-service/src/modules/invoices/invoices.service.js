'use strict';

const repo = require('./invoices.repository');
const { errors } = require('@arkela/common');

const { ROLES, PERMISSIONS, EVENTS, assertTransition } = require('@arkela/contracts');
const { branchScope, enqueueEvent, randomToken, sha256 } = require('@arkela/common');
function staff(req) {
  return (
    req.auth.roles.includes(ROLES.OWNER) || (req.auth.roles.includes(ROLES.ADMIN) && req.auth.perms.includes(PERMISSIONS.FINANCE_MANAGE))
  );
}
async function authorize(deps, req, family) {
  if (staff(req)) return branchScope(req);
  if (!family || !req.auth.roles.includes(ROLES.PARENT)) throw errors.forbidden();
  const contact = await deps.internal.get('masterdata', '/internal/families/' + family + '/contacts', { tenantId: req.tenantId });
  if (!contact?.parent_user_id || contact.parent_user_id !== req.auth.userId) throw errors.forbidden();
  return null;
}
exports.authorize = authorize;
exports.list = async (deps, req) => {
  const { limit, cursor, family_id } = req.valid.query;
  const branches = await authorize(deps, req, family_id);
  const { rows } = await deps.db.withTenant(req.tenantId, (c) =>
    repo.list(c, [req.tenantId, branches, family_id, cursor, limit + 1, !staff(req)]),
  );
  return { data: rows.slice(0, limit), next_cursor: rows.length > limit ? rows[limit - 1].id : null };
};
function access(req, branch) {
  const allowed = branchScope(req);
  if (allowed && !allowed.includes(branch)) throw errors.forbidden();
}
exports.access = access;
exports.create = ({ db }, req) =>
  db.withTenant(req.tenantId, async (c) => {
    const b = req.valid.body;
    access(req, b.branch_id);
    if (b.contract_id) await repo.contract(c, req.tenantId, b);
    else if (b.quota_sessions) throw errors.badRequest('Kuota membutuhkan kontrak');
    return repo.create(c, [req.tenantId, b.branch_id, b.family_id, b.contract_id, b.due_date, b.quota_sessions, req.auth.userId]);
  });
function invoice(fn) {
  return (deps, req) =>
    deps.db.withTenant(req.tenantId, async (c) => {
      const i = await repo.find(c, req.tenantId, req.valid.params.id);
      if (!i) throw errors.notFound('Invoice');
      if (staff(req)) access(req, i.branch_id);
      else {
        if (i.status === 'draft') throw errors.notFound('Invoice');
        await authorize(deps, req, i.family_id);
      }
      delete i.pay_token_hash;
      return fn(c, i, req.valid.body, deps.config);
    });
}
exports.detail = invoice(async (c, i, body, config) => {
  const result = await repo.detail(c, i);
  const { signed } = require('../../documents/storage');
  if (i.pdf_key === 'tenants/' + i.tenant_id + '/invoices/' + i.id + '.pdf' && i.status !== 'void')
    result.pdf_url = signed(config.storage, i.pdf_key);
  for (const p of result.payments)
    if (p.receipt_id && p.pdf_key === 'tenants/' + i.tenant_id + '/receipts/' + p.receipt_id + '.pdf')
      p.receipt_url = signed(config.storage, p.pdf_key);
  return result;
});
exports.item = invoice(async (c, i, b) => {
  if (i.status !== 'draft') throw errors.invalidTransition();
  if (b.type === 'transport') {
    const contract = await repo.contract(c, i.tenant_id, i);
    if (contract.mode !== 'home_visit' || !['both', 'charge_parent'].includes(contract.transport_billing))
      throw errors.badRequest('Transport tidak ditagihkan');
  }
  const amount = BigInt(b.quantity) * BigInt(b.unit_price) * (b.type === 'discount' ? -1n : 1n);
  const total = BigInt(i.total) + amount;
  if (total < 0n || total > BigInt(Number.MAX_SAFE_INTEGER)) throw errors.badRequest('Total tidak valid');
  return repo.item(c, i, b, amount);
});
exports.cancel = invoice(async (c, i, b) => {
  assertTransition('invoice', i.status, 'void');
  if (await require('../payments/payments.repository').pending(c, i)) throw errors.conflict('Transaksi aktif');
  if (BigInt(i.paid_total)) throw errors.conflict('Sudah ada pembayaran');
  return repo.cancel(c, i, b.reason);
});
async function issue(c, i, b) {
  assertTransition('invoice', i.status, 'issued');
  if (!Number.isSafeInteger(Number(i.total)) || Number(i.total) <= 0) throw errors.badRequest('Total tidak valid');
  const code = i.contract_id ? (await repo.contract(c, i.tenant_id, i)).branch_code : b.branch_code;
  if (!code) throw errors.badRequest('Kode cabang wajib diisi');
  const number = await repo.number(c, i.tenant_id, code, 'INV');
  const token = randomToken();
  const issued = await repo.issue(c, i, number, sha256(token));
  let pay_url = '/pay/' + token;
  if (
    process.env.ARKELA_SNAP_DEMO_TENANT === i.tenant_id &&
    process.env.NODE_ENV !== 'production' &&
    process.env.MIDTRANS_PRODUCTION !== 'true'
  ) {
    const snap = require('../payments/snap');
    pay_url = (await snap(c, i)).redirect_url;
  }
  await enqueueEvent(c, {
    producer: 'billing',
    tenantId: i.tenant_id,
    type: EVENTS.INVOICE_ISSUED,
    data: {
      invoice_id: i.id,
      number,
      family_id: i.family_id,
      contract_id: i.contract_id,
      total: Number(i.total),
      due_date: issued.due_date,
      pay_url,
    },
  });
  return { ...issued, pay_url };
}
exports.issue = invoice(issue);
exports.issueDraft = issue;
