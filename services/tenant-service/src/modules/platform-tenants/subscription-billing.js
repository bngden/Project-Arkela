'use strict';

const { uuidv7 } = require('@arkela/common');
const { applyStatusChange } = require('./platform-tenants.service');
const repo = require('./platform-tenants.repository');

const INVOICE_LEAD_DAYS = 7; // invoice diterbitkan H-7 sebelum periode berakhir
const GRACE_DAYS = 7; // masa tenggang setelah jatuh tempo sebelum suspended
const TRIAL_EXTRA_DAYS = 14; // trial lewat tanpa bayar +14 hari -> terminated

const isoDate = (d) => d.toISOString().slice(0, 10);

/** Langganan yang periode berikutnya perlu ditagih (belum ada invoice aktif untuk periode itu). */
async function findSubscriptionsToInvoice(client, today) {
  const { rows } = await client.query(
    `SELECT s.id AS subscription_id, s.tenant_id, s.price_snapshot, s.current_period_end
       FROM subscriptions s JOIN tenants t ON t.id = s.tenant_id
      WHERE s.status = 'active'
        AND t.status IN ('trial', 'active')
        AND s.current_period_end - $1::date <= $2
        AND NOT EXISTS (
          SELECT 1 FROM subscription_invoices i
           WHERE i.subscription_id = s.id AND i.period_start = s.current_period_end AND i.status <> 'void')`,
    [today, INVOICE_LEAD_DAYS],
  );
  return rows;
}

/** Nomor ARK/INV/{YYYY}/{MM}/{urut 5 digit}; kunci advisory mencegah dua nomor kembar dalam transaksi paralel. */
async function nextInvoiceNumber(client, today) {
  const prefix = `ARK/INV/${today.slice(0, 4)}/${today.slice(5, 7)}/`;
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [prefix]);
  const { rows } = await client.query('SELECT count(*)::int AS n FROM subscription_invoices WHERE number LIKE $1', [`${prefix}%`]);
  return `${prefix}${String(rows[0].n + 1).padStart(5, '0')}`;
}

async function issueInvoice(client, sub, today) {
  const periodStart = isoDate(new Date(sub.current_period_end));
  const start = new Date(`${periodStart}T00:00:00Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  const number = await nextInvoiceNumber(client, today);
  await client.query(
    `INSERT INTO subscription_invoices (id, tenant_id, subscription_id, number, period_start, period_end, amount, status, due_date)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'issued', $5)`,
    [uuidv7(), sub.tenant_id, sub.subscription_id, number, periodStart, isoDate(end), sub.price_snapshot],
  );
  return number;
}

/** Invoice terbit yang lewat jatuh tempo -> overdue (satu per satu agar kegagalan satu tenant tidak menghentikan yang lain). */
async function findOverdueCandidates(client, today) {
  const { rows } = await client.query(
    "SELECT id, tenant_id, number FROM subscription_invoices WHERE status = 'issued' AND due_date < $1::date",
    [today],
  );
  return rows;
}

/** Tenant past_due yang punya invoice overdue lewat masa tenggang. */
async function findTenantsToSuspend(client, today) {
  const { rows } = await client.query(
    `SELECT DISTINCT t.id
       FROM tenants t JOIN subscription_invoices i ON i.tenant_id = t.id
      WHERE t.status = 'past_due' AND i.status = 'overdue' AND i.due_date + $2::int < $1::date`,
    [today, GRACE_DAYS],
  );
  return rows;
}

async function findTrialsToTerminate(client, today) {
  const { rows } = await client.query(
    "SELECT id FROM tenants WHERE status = 'trial' AND trial_ends_at IS NOT NULL AND trial_ends_at::date + $2::int < $1::date",
    [today, TRIAL_EXTRA_DAYS],
  );
  return rows;
}

/**
 * Job TNT-21. Setiap langkah per-baris berjalan di transaksi sendiri (withSystem) dan
 * mengunci baris tenant, jadi aman dijalankan ulang dan tidak saling membatalkan.
 * CATATAN: pengingat H-7/H-3/H-0/H+3/H+6 tidak dikirim di sini — butuh event notifikasi yang belum
 * ada di katalog (lihat task/03-tenant-service/CATATAN.md).
 */
async function runSubscriptionBilling({ db, logger, now = () => new Date() }) {
  const today = isoDate(now());
  const summary = { invoiced: 0, overdue: 0, past_due: 0, suspended: 0, terminated: 0, skipped_no_price: 0 };

  const each = async (rows, fn, what) => {
    for (const row of rows) {
      try {
        await db.withSystem((client) => fn(client, row));
      } catch (err) {
        logger.error({ err, what, id: row.id || row.subscription_id }, 'langkah penagihan langganan gagal');
      }
    }
  };

  // 1. Terbitkan invoice H-7 (tenant dengan harga belum ditentukan dilewati).
  const toInvoice = await db.withSystem((client) => findSubscriptionsToInvoice(client, today));
  await each(toInvoice, async (client, sub) => {
    if (sub.price_snapshot === null) { summary.skipped_no_price += 1; return; }
    await issueInvoice(client, sub, today);
    summary.invoiced += 1;
  }, 'issue-invoice');

  // 2. Invoice lewat jatuh tempo -> overdue; tenant active -> past_due.
  const overdue = await db.withSystem((client) => findOverdueCandidates(client, today));
  await each(overdue, async (client, inv) => {
    await client.query("UPDATE subscription_invoices SET status = 'overdue' WHERE id = $1 AND status = 'issued'", [inv.id]);
    summary.overdue += 1;
    const tenant = await repo.findTenantForUpdate(client, inv.tenant_id);
    if (tenant && tenant.status === 'active') {
      await applyStatusChange(client, { tenantId: tenant.id, from: 'active', to: 'past_due', reason: `Invoice ${inv.number} lewat jatuh tempo` });
      summary.past_due += 1;
    }
  }, 'mark-overdue');

  // 3. Lewat masa tenggang 7 hari -> suspended.
  const toSuspend = await db.withSystem((client) => findTenantsToSuspend(client, today));
  await each(toSuspend, async (client, row) => {
    const tenant = await repo.findTenantForUpdate(client, row.id);
    if (!tenant || tenant.status !== 'past_due') return; // sudah berubah sejak dipindai
    await applyStatusChange(client, { tenantId: tenant.id, from: 'past_due', to: 'suspended', reason: 'Melewati masa tenggang pembayaran 7 hari' });
    summary.suspended += 1;
  }, 'suspend');

  // 4. Trial lewat tanpa bayar -> terminated.
  const trials = await db.withSystem((client) => findTrialsToTerminate(client, today));
  await each(trials, async (client, row) => {
    const tenant = await repo.findTenantForUpdate(client, row.id);
    if (!tenant || tenant.status !== 'trial') return;
    await applyStatusChange(client, { tenantId: tenant.id, from: 'trial', to: 'terminated', reason: 'Trial berakhir tanpa pembayaran' });
    summary.terminated += 1;
  }, 'terminate-trial');

  logger.info(summary, 'penagihan langganan selesai');
  return summary;
}

/** Job TNT-15: coba ulang pembuatan akun Owner (IDN-15 idempoten) untuk tenant owner_pending. */
async function runRetryOwnerAccount({ db, logger, service }) {
  const pending = await db.withSystem(async (client) => {
    const { rows } = await client.query(
      "SELECT id, owner_email, owner_phone FROM tenants WHERE owner_pending AND status <> 'terminated' ORDER BY created_at LIMIT 50",
    );
    return rows;
  });
  let ok = 0;
  for (const t of pending) {
    try {
      const ownerName = (await repo.findOwnerName(db, t.id)) || t.owner_email;
      await service.provisionOwner({ tenantId: t.id, fullName: ownerName, email: t.owner_email, phone: t.owner_phone });
      ok += 1;
    } catch (err) {
      logger.warn({ err, tenant_id: t.id }, 'retry akun Owner masih gagal; dicoba lagi pada siklus berikutnya');
    }
  }
  if (pending.length) logger.info({ pending: pending.length, ok }, 'retry akun Owner selesai');
  return { pending: pending.length, ok };
}

module.exports = { runSubscriptionBilling, runRetryOwnerAccount, GRACE_DAYS, TRIAL_EXTRA_DAYS, INVOICE_LEAD_DAYS };
