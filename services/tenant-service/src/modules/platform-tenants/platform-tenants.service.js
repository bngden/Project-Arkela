'use strict';

const { EVENTS, assertTransition } = require('@arkela/contracts');
const { AppError, enqueueEvent, errors, uuidv7, env } = require('@arkela/common');
const repo = require('./platform-tenants.repository');
const branchesRepo = require('../branches/branches.repository');

const DAY_MS = 24 * 3600 * 1000;
const TRIAL_DAYS = 14;
const UNIQUE_VIOLATION = '23505';
const isoDate = (d) => d.toISOString().slice(0, 10);

/**
 * Mengubah status tenant: validasi mesin status, simpan riwayat + audit, terbitkan event perubahan status.
 * HARUS dipanggil di dalam transaksi pemanggil (client yang sama dengan penguncian baris tenant).
 * Dipakai TNT-03, TNT-05, dan job TNT-21 agar aturannya satu.
 */
async function applyStatusChange(client, { tenantId, from, to, reason = null, actorUserId = null, requestId = null }) {
  assertTransition('tenant', from, to);
  await repo.updateTenantStatus(client, { id: tenantId, status: to });
  await repo.insertStatusHistory(client, { id: uuidv7(), tenantId, from, to, reason, changedBy: actorUserId });
  await repo.insertAuditLog(client, {
    id: uuidv7(), actorUserId, action: 'tenant.status_updated', targetType: 'tenant', targetId: tenantId, metadata: { from, to, reason },
  });
  await enqueueEvent(client, {
    producer: 'tenant', type: EVENTS.TENANT_STATUS_CHANGED, tenantId, requestId, data: { tenant_id: tenantId, from, to, reason },
  });
}

function createPlatformTenantsService({ db, internal, logger }) {
  /**
   * Membuat akun Owner lewat Identity (IDN-15, idempoten). Dipakai TNT-01 dan job TNT-15.
   * Berhasil -> owner_user_id terisi dan owner_pending=false. Gagal -> galat dilempar (owner_pending tetap true).
   */
  async function provisionOwner({ tenantId, requestId = null, fullName, email, phone }) {
    const body = { full_name: fullName, email, role: 'owner' };
    if (phone) body.phone = phone;
    const res = await internal.post('identity', '/internal/users', body, { tenantId, requestId, idempotencyKey: `owner-${tenantId}` });
    await repo.setOwner(db, { tenantId, ownerUserId: res.user_id });
    return res.user_id;
  }

  /** TNT-01 Registrasi tenant: tenant(trial) + Cabang Utama + langganan + event dalam SATU transaksi. */
  async function createTenant({ actorUserId, requestId, body }) {
    const tenantId = uuidv7();
    const start = body.start_date ? new Date(`${body.start_date}T00:00:00Z`) : new Date();
    const trialEndsAt = new Date(start.getTime() + TRIAL_DAYS * DAY_MS);

    try {
      await db.withTenant(tenantId, async (client) => {
        const plan = await repo.findAvailablePlan(client, body.plan_code);
        if (!plan) {
          throw errors.validation({ issues: [{ in: 'body', path: 'plan_code', message: 'Paket tidak ditemukan atau tidak tersedia.' }] });
        }
        if (await repo.slugExists(client, body.slug)) throw errors.conflict(`Slug "${body.slug}" sudah dipakai.`, { field: 'slug' });

        await repo.insertTenant(client, {
          id: tenantId, name: body.name, slug: body.slug, planId: plan.id, city: body.city, timezone: body.timezone,
          ownerEmail: body.owner_email, ownerPhone: body.owner_phone, trialEndsAt,
        });
        await branchesRepo.insertBranch(client, { id: uuidv7(), tenantId, code: 'UTAMA', name: 'Cabang Utama' });
        await repo.insertSubscription(client, {
          id: uuidv7(), tenantId, planId: plan.id, priceSnapshot: plan.price_monthly, periodStart: isoDate(start), periodEnd: isoDate(trialEndsAt),
        });
        await repo.insertSubdomain(client, { id: uuidv7(), tenantId, domain: `${body.slug}.${env('TENANT_BASE_DOMAIN', 'arkela.id')}` });
        await repo.insertStatusHistory(client, { id: uuidv7(), tenantId, from: null, to: 'trial', reason: 'Registrasi tenant', changedBy: actorUserId });
        await repo.insertAuditLog(client, {
          id: uuidv7(), actorUserId, action: 'tenant.registered', targetType: 'tenant', targetId: tenantId,
          metadata: { slug: body.slug, plan_code: body.plan_code, owner_name: body.owner_name },
        });
        await enqueueEvent(client, {
          producer: 'tenant',
          type: EVENTS.TENANT_CREATED,
          tenantId,
          requestId,
          data: {
            tenant_id: tenantId, slug: body.slug, name: body.name, owner_user_id: null,
            owner_email: body.owner_email, owner_phone: body.owner_phone ?? null, plan_code: body.plan_code,
          },
        });
      });
    } catch (err) {
      if (err.code === UNIQUE_VIOLATION) throw errors.conflict(`Slug "${body.slug}" sudah dipakai.`, { field: 'slug' });
      throw err;
    }

    // Di luar transaksi: kegagalan Identity TIDAK membatalkan tenant; owner_pending=true dan job TNT-15 mencoba ulang.
    try {
      await provisionOwner({ tenantId, requestId, fullName: body.owner_name, email: body.owner_email, phone: body.owner_phone });
    } catch (err) {
      logger.warn({ err, tenant_id: tenantId }, 'akun Owner gagal dibuat; akan dicoba ulang oleh job retry-owner-account');
    }
    return db.withTransaction((client) => repo.findTenant(client, tenantId));
  }

  /** TNT-02 */
  async function listTenants(query) {
    return db.withTransaction(async (client) => {
      const rows = await repo.listTenants(client, query);
      const data = rows.slice(0, query.limit);
      return { data, next_cursor: rows.length > query.limit ? data[data.length - 1].id : null };
    });
  }

  /** TNT-03 */
  async function changeStatus({ actorUserId, requestId, id, status, reason }) {
    return db.withTransaction(async (client) => {
      const tenant = await repo.findTenantForUpdate(client, id);
      if (!tenant) throw errors.notFound('Lembaga');
      await applyStatusChange(client, { tenantId: id, from: tenant.status, to: status, reason: reason ?? null, actorUserId, requestId });
      return { ...tenant, status };
    });
  }

  /** TNT-04 Upsert paket berdasarkan code. Langganan yang berjalan tidak berubah (price_snapshot). */
  async function upsertPlan({ actorUserId, body }) {
    return db.withTransaction(async (client) => {
      const existing = await repo.findPlanForUpdate(client, body.code);
      if (!existing && !body.name) {
        throw errors.validation({ issues: [{ in: 'body', path: 'name', message: 'name wajib saat membuat paket baru.' }] });
      }
      const { code: _code, ...patch } = body;
      const merged = { ...(existing || { modules: [], is_available: true }), ...patch, code: body.code };
      const row = {
        code: merged.code, name: merged.name,
        price_monthly: merged.price_monthly ?? null, price_yearly: merged.price_yearly ?? null,
        max_branches: merged.max_branches ?? null, max_active_tutors: merged.max_active_tutors ?? null,
        max_active_students: merged.max_active_students ?? null, wa_quota_monthly: merged.wa_quota_monthly ?? null,
        storage_mb: merged.storage_mb ?? null, modules: merged.modules, is_available: merged.is_available,
      };
      const plan = existing ? await repo.updatePlan(client, row) : await repo.insertPlan(client, { id: uuidv7(), ...row });
      await repo.insertAuditLog(client, {
        id: uuidv7(), actorUserId, action: existing ? 'plan.updated' : 'plan.created', targetType: 'plan', targetId: plan.id,
        metadata: { code: plan.code, changed: Object.keys(patch) },
      });
      return { plan, created: !existing };
    });
  }

  /** TNT-05 Verifikasi pembayaran: invoice paid -> periode diperpanjang; tenant non-active -> active. */
  async function markInvoicePaid({ actorUserId, requestId, id }) {
    return db.withTransaction(async (client) => {
      const invoice = await repo.findInvoiceForUpdate(client, id);
      if (!invoice) throw errors.notFound('Invoice');
      if (!['issued', 'overdue'].includes(invoice.status)) {
        throw new AppError('INVALID_STATE_TRANSITION', `Invoice berstatus "${invoice.status}" tidak dapat ditandai lunas.`, { from: invoice.status, to: 'paid' });
      }
      const tenant = await repo.findTenantForUpdate(client, invoice.tenant_id);
      const paid = await repo.markInvoicePaid(client, id);
      await repo.extendSubscription(client, { id: invoice.subscription_id, periodStart: invoice.period_start, periodEnd: invoice.period_end });
      await repo.insertAuditLog(client, {
        id: uuidv7(), actorUserId, action: 'subscription_invoice.paid', targetType: 'subscription_invoice', targetId: id,
        metadata: { number: invoice.number, tenant_id: invoice.tenant_id },
      });
      let status = tenant.status;
      if (status !== 'active') {
        await applyStatusChange(client, {
          tenantId: tenant.id, from: status, to: 'active', reason: `Pembayaran invoice ${invoice.number} diverifikasi`, actorUserId, requestId,
        });
        status = 'active';
      }
      return { invoice: paid, tenant: { id: tenant.id, status } };
    });
  }

  const listInvoices = () => db.withTransaction((client) => repo.listInvoices(client));

  return { createTenant, listTenants, changeStatus, upsertPlan, markInvoicePaid, provisionOwner, listInvoices };
}

module.exports = { createPlatformTenantsService, applyStatusChange };
