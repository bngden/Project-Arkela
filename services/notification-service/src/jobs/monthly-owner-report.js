'use strict';

module.exports = async ({ db, internal, logger }) => {
  if (new Date().getUTCDate() !== 1) return;
  const { rows: tenants } = await db.withSystem((c) =>
    c.query(
      `SELECT tenant_id FROM notifications
       UNION SELECT tenant_id FROM outbound_messages
       UNION SELECT tenant_id FROM report_snapshots`,
    ),
  );
  for (const { tenant_id: tenantId } of tenants) {
    await db.withTenant(tenantId, async (c) => {
      try {
        const period = new Date().toISOString().slice(0, 7);
        const report = await internal.get(
          'billing',
          '/internal/stats/revenue?period=' + period,
          { tenantId, retries: 0 },
        );
        await c.query(
          `INSERT INTO report_snapshots(tenant_id,report_type,period,data,incomplete_sources)
           VALUES($1,'monthly-owner',$2,$3,'{}')
           ON CONFLICT(tenant_id,report_type,period,branch_id) DO UPDATE
           SET data=excluded.data,incomplete_sources=excluded.incomplete_sources,generated_at=now()`,
          [tenantId, period, JSON.stringify(report)],
        );
        await c.query(
          `INSERT INTO notifications(tenant_id,user_id,code,title,body)
           SELECT $1,$2,'N-15','Laporan bulanan','Laporan operasional bulanan tersedia.'
           WHERE false`,
          [tenantId, tenantId],
        );
      } catch (err) {
        logger.warn({ tenant_id: tenantId, error: err.message }, 'Laporan owner bulanan gagal dibuat');
      }
    });
  }
};
