'use strict';

/**
 * Akses data modul "platform-tenants". Tabel platform (tenants, plans, subscriptions,
 * subscription_invoices, tenant_status_histories, platform_audit_logs, tenant_domains) TIDAK memakai RLS.
 * branches (ber-RLS) hanya disentuh lewat client dari db.withTenant().
 */

const TENANT_COLUMNS = `t.id, t.name, t.slug, t.status, t.city, t.timezone, t.owner_user_id, t.owner_email, t.owner_phone,
  t.owner_pending, t.trial_ends_at, t.created_at, p.code AS plan_code`;

async function findAvailablePlan(client, code) {
  const { rows } = await client.query(
    'SELECT id, code, price_monthly FROM plans WHERE code = $1 AND is_available',
    [code],
  );
  return rows[0] || null;
}

async function slugExists(client, slug) {
  const { rows } = await client.query('SELECT 1 FROM tenants WHERE slug = $1', [slug]);
  return rows.length > 0;
}

async function insertTenant(client, t) {
  await client.query(
    `INSERT INTO tenants (id, name, slug, status, plan_id, city, timezone, owner_email, owner_phone, owner_pending, trial_ends_at)
     VALUES ($1, $2, $3, 'trial', $4, $5, $6, $7, $8, true, $9)`,
    [t.id, t.name, t.slug, t.planId, t.city ?? null, t.timezone, t.ownerEmail, t.ownerPhone ?? null, t.trialEndsAt],
  );
}

async function insertSubscription(client, s) {
  await client.query(
    `INSERT INTO subscriptions (id, tenant_id, plan_id, billing_cycle, price_snapshot, current_period_start, current_period_end)
     VALUES ($1, $2, $3, 'monthly', $4, $5, $6)`,
    [s.id, s.tenantId, s.planId, s.priceSnapshot ?? null, s.periodStart, s.periodEnd],
  );
}

async function insertSubdomain(client, { id, tenantId, domain }) {
  await client.query(
    "INSERT INTO tenant_domains (id, tenant_id, domain, type, verified_at) VALUES ($1, $2, $3, 'subdomain', now())",
    [id, tenantId, domain],
  );
}

async function insertStatusHistory(client, h) {
  await client.query(
    `INSERT INTO tenant_status_histories (id, tenant_id, from_status, to_status, reason, changed_by)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [h.id, h.tenantId, h.from ?? null, h.to, h.reason ?? null, h.changedBy ?? null],
  );
}

async function insertAuditLog(client, a) {
  await client.query(
    `INSERT INTO platform_audit_logs (id, actor_user_id, action, target_type, target_id, metadata)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [a.id, a.actorUserId ?? null, a.action, a.targetType, a.targetId ?? null, JSON.stringify(a.metadata || {})],
  );
}

async function setOwner(db, { tenantId, ownerUserId }) {
  await db.query('UPDATE tenants SET owner_user_id = $2, owner_pending = false, updated_at = now() WHERE id = $1', [tenantId, ownerUserId]);
}

async function findTenant(client, id) {
  const { rows } = await client.query(`SELECT ${TENANT_COLUMNS} FROM tenants t JOIN plans p ON p.id = t.plan_id WHERE t.id = $1`, [id]);
  return rows[0] || null;
}

async function findTenantForUpdate(client, id) {
  const { rows } = await client.query(
    `SELECT ${TENANT_COLUMNS} FROM tenants t JOIN plans p ON p.id = t.plan_id WHERE t.id = $1 FOR UPDATE OF t`,
    [id],
  );
  return rows[0] || null;
}

async function listTenants(client, { status, q, cursor, limit }) {
  const { rows } = await client.query(
    `SELECT ${TENANT_COLUMNS}
       FROM tenants t JOIN plans p ON p.id = t.plan_id
      WHERE ($1::text IS NULL OR t.status = $1)
        AND ($2::text IS NULL OR t.name ILIKE '%' || $2 || '%' OR t.slug ILIKE '%' || $2 || '%')
        AND ($3::uuid IS NULL OR t.id < $3)
      ORDER BY t.id DESC
      LIMIT $4`,
    [status || null, q || null, cursor || null, limit + 1],
  );
  return rows;
}

async function updateTenantStatus(client, { id, status }) {
  await client.query('UPDATE tenants SET status = $2, updated_at = now() WHERE id = $1', [id, status]);
}

const PLAN_COLUMNS = `id, code, name, price_monthly, price_yearly, max_branches, max_active_tutors, max_active_students,
  wa_quota_monthly, storage_mb, modules, is_available`;

async function findPlanForUpdate(client, code) {
  const { rows } = await client.query(`SELECT ${PLAN_COLUMNS} FROM plans WHERE code = $1 FOR UPDATE`, [code]);
  return rows[0] || null;
}

async function insertPlan(client, p) {
  const { rows } = await client.query(
    `INSERT INTO plans (id, code, name, price_monthly, price_yearly, max_branches, max_active_tutors, max_active_students,
                        wa_quota_monthly, storage_mb, modules, is_available)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING ${PLAN_COLUMNS}`,
    [p.id, p.code, p.name, p.price_monthly, p.price_yearly, p.max_branches, p.max_active_tutors, p.max_active_students,
      p.wa_quota_monthly, p.storage_mb, p.modules, p.is_available],
  );
  return rows[0];
}

async function updatePlan(client, p) {
  const { rows } = await client.query(
    `UPDATE plans SET name = $2, price_monthly = $3, price_yearly = $4, max_branches = $5, max_active_tutors = $6,
            max_active_students = $7, wa_quota_monthly = $8, storage_mb = $9, modules = $10, is_available = $11
      WHERE code = $1
      RETURNING ${PLAN_COLUMNS}`,
    [p.code, p.name, p.price_monthly, p.price_yearly, p.max_branches, p.max_active_tutors, p.max_active_students,
      p.wa_quota_monthly, p.storage_mb, p.modules, p.is_available],
  );
  return rows[0];
}

async function findInvoiceForUpdate(client, id) {
  const { rows } = await client.query(
    `SELECT id, tenant_id, subscription_id, number, period_start, period_end, status
       FROM subscription_invoices WHERE id = $1 FOR UPDATE`,
    [id],
  );
  return rows[0] || null;
}

async function markInvoicePaid(client, id) {
  const { rows } = await client.query(
    "UPDATE subscription_invoices SET status = 'paid', paid_at = now() WHERE id = $1 RETURNING id, number, status, paid_at",
    [id],
  );
  return rows[0];
}

/** Periode langganan hanya maju (GREATEST), tidak pernah mundur oleh invoice lama. */
async function extendSubscription(client, { id, periodStart, periodEnd }) {
  await client.query(
    `UPDATE subscriptions
        SET current_period_start = GREATEST(current_period_start, $2::date),
            current_period_end = GREATEST(current_period_end, $3::date)
      WHERE id = $1`,
    [id, periodStart, periodEnd],
  );
}

/** Nama Owner dari log audit registrasi (tabel tenants tidak menyimpan nama Owner). */
async function findOwnerName(db, tenantId) {
  const { rows } = await db.query(
    `SELECT metadata->>'owner_name' AS owner_name
       FROM platform_audit_logs
      WHERE target_id = $1 AND action = 'tenant.registered'
      ORDER BY created_at DESC LIMIT 1`,
    [tenantId],
  );
  return rows[0] ? rows[0].owner_name : null;
}

async function listInvoices(client) {
  const { rows } = await client.query(
    `SELECT i.id, i.number, i.status, i.amount, to_char(i.due_date, 'YYYY-MM-DD') AS due_date,
            to_char(i.period_start, 'YYYY-MM-DD') AS period_start, to_char(i.period_end, 'YYYY-MM-DD') AS period_end,
            i.paid_at, t.name AS tenant_name
       FROM subscription_invoices i JOIN tenants t ON t.id = i.tenant_id
      ORDER BY i.created_at DESC LIMIT 200`,
  );
  return rows.map((r) => ({ ...r, amount: Number(r.amount) }));
}

module.exports = {
  listInvoices,
  findAvailablePlan, slugExists, insertTenant, insertSubscription, insertSubdomain, insertStatusHistory, insertAuditLog,
  setOwner, findTenant, findTenantForUpdate, listTenants, updateTenantStatus,
  findPlanForUpdate, insertPlan, updatePlan, findInvoiceForUpdate, markInvoicePaid, extendSubscription, findOwnerName,
};
