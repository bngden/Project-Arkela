'use strict';

const repo = require('./periods.repository');
const { errors } = require('@arkela/common');

const { assertTransition, EVENTS } = require('@arkela/contracts');
const { enqueueEvent } = require('@arkela/common');
exports.list = ({ db }, req) =>
  db.withTenant(req.tenantId, async (c) => {
    const { limit, cursor } = req.valid.query;
    const { rows } = await repo.list(c, [req.tenantId, cursor, limit + 1]);
    return { data: rows.slice(0, limit), next_cursor: rows.length > limit ? rows[limit - 1].id : null };
  });
function period(fn) {
  return ({ db }, req) =>
    db.withTenant(req.tenantId, async (c) => {
      const p = await repo.lock(c, req.tenantId, req.valid.params.id);
      if (!p) throw errors.notFound('Periode');
      return fn(c, p, req.auth.userId);
    });
}
exports.detail = period(async (c, p) => ({ ...p, payrolls: await repo.summary(c, p) }));
async function close(c, p) {
  if (p.status !== 'draft') throw errors.invalidTransition();
  await repo.collect(c, p);
  return repo.summary(c, p);
}
exports.close = period(close);
exports.adjust = ({ db }, req) =>
  db.withTenant(req.tenantId, async (c) => {
    const id = req.valid.params.id;
    const p = await repo.forPayroll(c, req.tenantId, id);
    if (!p) throw errors.notFound('Payroll');
    if (p.status !== 'draft') throw errors.invalidTransition();
    return repo.adjust(c, p, id, req.valid.body, req.auth.userId);
  });
function advance(status, type) {
  return period(async (c, p, user) => {
    assertTransition('payroll', p.status, status);
    const rows = await repo.summary(c, p);
    if (!p.closed_at || !rows.length) throw errors.conflict('Belum ada payroll tertutup');
    for (const r of rows) {
      assertTransition('payroll', r.status, status);
      if (BigInt(r.total_amount) < 0n) throw errors.conflict('Total honor negatif');
    }
    await repo.advance(c, p, user, status);
    const data = { period_id: p.id, payroll_ids: rows.map((r) => r.id) };
    if (status === 'approved') data.tutor_ids = rows.map((r) => r.tutor_id);
    await enqueueEvent(c, { producer: 'payroll', type, tenantId: p.tenant_id, data });
    return { ...data, status };
  });
}
exports.approve = advance('approved', EVENTS.PAYROLL_APPROVED);
exports.transfer = advance('transferred', EVENTS.PAYROLL_TRANSFERRED);

exports.scheduled = async ({ db, internal, logger }) => {
  const { rows } = await db.withSystem((c) => c.query("SELECT DISTINCT tenant_id FROM payroll_items WHERE status='pending'"));
  for (const { tenant_id: t } of rows) {
    try {
      const settings = await internal.get('tenant', '/internal/settings', { tenantId: t });
      const day = settings.payroll_closing_day;
      if (!Number.isInteger(day) || day < 1 || day > 31) throw errors.badRequest('Tanggal tutup buku belum tersedia');
      await db.withTenant(t, async (c) => {
        const p = await repo.current(c, t, day, settings.timezone || 'Asia/Jakarta');
        if (p && p.status === 'draft') await close(c, p);
      });
    } catch (err) {
      logger.warn({ err, tenant_id: t }, 'Tutup buku tidak berhasil');
    }
  }
};
