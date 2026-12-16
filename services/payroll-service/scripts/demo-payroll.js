'use strict';

const { randomUUID } = require('node:crypto');
const { loadConfig, createDb } = require('@arkela/common');
const { EVENTS } = require('@arkela/contracts');
const { z } = require('zod');
const periods = require('../src/modules/periods/periods.service');
const { generate } = require('../src/documents/payroll');
const handlers = require('../src/events/handlers').buildHandlers();

async function demo() {
  const [tenantId, tutor_id] = z.array(z.string().uuid()).length(2).parse(process.argv.slice(2));
  const config = loadConfig('payroll');
  if (config.isProduction || !['localhost', '127.0.0.1'].includes(new URL(config.databaseUrl).hostname))
    throw new Error('Demo hanya untuk database lokal');
  const db = createDb(config.databaseUrl);
  const period = randomUUID(),
    contract_id = randomUUID(),
    branch_id = randomUUID();
  const req = { tenantId, auth: { userId: randomUUID() }, valid: { params: { id: period } } };
  try {
    await db.withTenant(tenantId, async (client) => {
      // Hanya tenant demo baru. Perhitungan dan persetujuan menggunakan modul payroll asli.
      const { rows } = await client.query(
        'SELECT 1 FROM payroll_items WHERE tenant_id=$1 UNION ALL SELECT 1 FROM payroll_periods WHERE tenant_id=$1 LIMIT 1',
        [tenantId],
      );
      if (rows.length) throw new Error('Gunakan tenant khusus demo baru');
      const call = (type, data) => handlers[type]({ tenant_id: tenantId, data }, { client });
      const students = [{ student_id: randomUUID() }];
      await call(EVENTS.CONTRACT_CREATED, {
        contract_id,
        subject_ids: [randomUUID()],
        start_date: '2026-01-01',
        mode: 'home_visit',
        transport_billing: 'both',
        transport_fee: 15000,
        tutor_fee_per_session: 100000,
      });
      for (let n = 0; n < 4; n++)
        await call(EVENTS.SESSION_REPORTED, {
          contract_id,
          tutor_id,
          branch_id,
          students,
          session_id: randomUUID(),
          starts_at: new Date(Date.UTC(2026, 10, 2 + n * 7, 8)),
          actual_duration_min: 90,
          mode: 'home_visit',
        });
      await client.query("INSERT INTO payroll_periods(id,tenant_id,period_start,period_end) VALUES($1,$2,'2026-11-01','2026-11-30')", [
        period,
        tenantId,
      ]);
    });
    const [r] = await periods.close({ db }, req);
    req.valid.params.id = r.id;
    for (const [type, amount, reason] of [
      ['bonus', 50000, 'Kehadiran'],
      ['deduction', 10000, 'Koreksi periode lalu'],
    ]) {
      req.valid.body = { type, amount, reason };
      await periods.adjust({ db }, req);
    }
    req.valid.params.id = period;
    await periods.approve({ db }, req);
    const internal = { get: async () => ({ full_name: 'Dewi Larasati (Demo)', bank_account_masked: '****1234' }) };
    await db.withTenant(tenantId, (c) => generate(c, config.storage, internal, tenantId, r.id));
    const { payrolls } = await periods.detail({ db }, req);
    if (!payrolls[0].slip_pdf_key || Number(payrolls[0].total_amount) !== 500000) throw new Error('Slip demo tidak sesuai');
    process.stdout.write('Slip demo disetujui. Honor bersih Rp500.000.\n');
  } finally {
    await db.close();
  }
}
demo().catch((err) => {
  process.stderr.write(err.message + '\n');
  process.exitCode = 1;
});
