'use strict';

const repo = require('./broadcasts.repository');
const { errors } = require('@arkela/common');

exports.create = async ({ db }, req) =>
  db.withTenant(req.tenantId, async (c) => {
    const b = req.valid.body;
    const status = b.scheduled_at ? 'scheduled' : 'sending';
    const result = await repo.create(c, [
      req.tenantId,
      b.template_code,
      b.category,
      JSON.stringify(b.segment),
      b.scheduled_at || null,
      status,
      req.auth.userId,
    ]);
    const broadcast = result.rows[0];
    if (!b.scheduled_at) {
      const recipients = Array.isArray(b.segment.recipients) ? b.segment.recipients : [];
      for (const recipient of recipients) {
        if (typeof recipient !== 'string') continue;
        const optout = await c.query('SELECT 1 FROM contact_optouts WHERE tenant_id=$1 AND phone=$2', [
          req.tenantId,
          recipient,
        ]);
        if (optout.rows.length) continue;
        const message = await c.query(
          `INSERT INTO outbound_messages(tenant_id,notification_code,channel,recipient,template_code,variables,broadcast_id)
           VALUES($1,$2,'whatsapp',$3,$4,$5,$6)
           ON CONFLICT DO NOTHING RETURNING id`,
          [req.tenantId, b.template_code, recipient, b.template_code, JSON.stringify({}), broadcast.id],
        );
        if (message.rows.length)
          await c.query(
            'INSERT INTO broadcast_recipients(broadcast_id,recipient,tenant_id,message_id) VALUES($1,$2,$3,$4)',
            [broadcast.id, recipient, req.tenantId, message.rows[0].id],
          );
      }
      await c.query("UPDATE broadcasts SET status='done' WHERE tenant_id=$1 AND id=$2", [req.tenantId, broadcast.id]);
      broadcast.status = 'done';
    }
    return broadcast;
  });

exports.report = async ({ db }, req) =>
  db.withTenant(req.tenantId, async (c) => {
    const found = await repo.find(c, req.tenantId, req.valid.params.id);
    if (!found.rows.length) throw errors.notFound('Broadcast');
    const recipients = await repo.recipients(c, req.tenantId, req.valid.params.id);
    return {
      broadcast: found.rows[0],
      data: recipients.rows,
      summary: recipients.rows.reduce(
        (sum, r) => {
          sum[r.status || 'queued'] = (sum[r.status || 'queued'] || 0) + 1;
          return sum;
        },
        { queued: 0, sent: 0, delivered: 0, read: 0, failed: 0 },
      ),
    };
  });
