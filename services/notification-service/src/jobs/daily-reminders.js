'use strict';

module.exports = async ({ db, internal, logger }) => {
  const { rows: tenants } = await db.withSystem((c) =>
    c.query('SELECT DISTINCT tenant_id FROM notifications'),
  );
  for (const { tenant_id: tenantId } of tenants) {
    await db.withTenant(tenantId, async (c) => {
      try {
        const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
        const sessions = await internal.get(
          'scheduling',
          '/internal/stats/sessions?period=' + tomorrow.slice(0, 7),
          { tenantId, retries: 0 },
        );
        const rows = Array.isArray(sessions) ? sessions : sessions?.data || [];
        for (const session of rows) {
          if (!session.branch_id || !session.starts_at || !String(session.starts_at).startsWith(tomorrow)) continue;
          await c.query(
            `INSERT INTO notifications(tenant_id,user_id,code,title,body)
             SELECT $1,$2,'N-05','Pengingat sesi','Sesi dijadwalkan besok.' FROM (VALUES($2::uuid)) v
             ON CONFLICT DO NOTHING`,
            [tenantId, session.tutor_id || session.owner_user_id],
          );
        }
      } catch (err) {
        logger.warn({ tenant_id: tenantId, error: err.message }, 'Pengingat harian gagal diperoleh');
      }
    });
  }
};
