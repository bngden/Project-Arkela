'use strict';

const { enqueueEvent } = require('@arkela/common');
const { EVENTS, assertTransition } = require('@arkela/contracts');
module.exports = async ({ db }) => {
  const { rows: tenants } = await db.withSystem((c) =>
    c.query("SELECT DISTINCT tenant_id FROM invoices WHERE status IN ('issued','partially_paid','overdue') AND due_date<=current_date+1"),
  );
  for (const { tenant_id: t } of tenants)
    await db.withTenant(t, async (c) => {
      const { rows } = await c.query(
        `SELECT *,current_date-due_date AS days FROM invoices WHERE tenant_id=$1 AND status IN ('issued','partially_paid','overdue') AND due_date<=current_date+1 AND ((current_date-due_date IN (-1,0,3) AND NOT current_date-due_date=ANY(reminder_days)) OR (due_date<current_date AND status<>'overdue')) FOR UPDATE SKIP LOCKED`,
        [t],
      );
      for (const i of rows) {
        if (i.days > 0 && i.status !== 'overdue') {
          assertTransition('invoice', i.status, 'overdue');
          await c.query("UPDATE invoices SET status='overdue',updated_at=now() WHERE tenant_id=$1 AND id=$2", [t, i.id]);
        }
        if (![-1, 0, 3].includes(i.days)) continue;
        await c.query('UPDATE invoices SET reminder_days=array_append(reminder_days,$3) WHERE tenant_id=$1 AND id=$2', [t, i.id, i.days]);
        await enqueueEvent(c, {
          producer: 'billing',
          type: EVENTS.INVOICE_OVERDUE,
          tenantId: t,
          data: { invoice_id: i.id, number: i.number, family_id: i.family_id, days_overdue: i.days },
        });
      }
    });
};
