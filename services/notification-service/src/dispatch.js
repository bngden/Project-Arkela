'use strict';

const { sendTemplate } = require('./integrations/whatsapp');
const { EVENTS } = require('@arkela/contracts');
const { enqueueEvent } = require('@arkela/common');

async function statuses(c) {
  const logs = await c.query(
    "SELECT id,payload FROM webhook_logs WHERE provider='whatsapp' AND signature_valid AND processed_at IS NULL ORDER BY received_at LIMIT 50 FOR UPDATE SKIP LOCKED",
  );
  for (const log of logs.rows) {
    for (const entry of log.payload.entry || [])
      for (const change of entry.changes || [])
        for (const s of change.value?.statuses || []) {
          if (!['delivered', 'read', 'failed'].includes(s.status)) continue;
          await c.query(
            `UPDATE outbound_messages SET status=$2::varchar,updated_at=now() WHERE provider_message_id=$1 AND (status='sent' OR (status='delivered' AND $2::varchar='read'))`,
            [s.id, s.status],
          );
        }
    await c.query('UPDATE webhook_logs SET processed_at=now() WHERE id=$1', [log.id]);
  }
}
async function send(c) {
  const { rows } = await c.query(`SELECT m.*,tpl.provider_template_name,tpl.language FROM outbound_messages m
JOIN LATERAL (SELECT * FROM message_templates WHERE (tenant_id=m.tenant_id OR tenant_id IS NULL) AND channel=m.channel AND code=m.template_code ORDER BY tenant_id NULLS LAST LIMIT 1) tpl ON true
WHERE m.channel='whatsapp' AND m.status='queued' AND m.next_attempt_at<=now() AND m.broadcast_id IS NULL AND tpl.is_active AND tpl.provider_template_name IS NOT NULL
ORDER BY m.priority,m.created_at LIMIT 1 FOR UPDATE OF m SKIP LOCKED`);
  const m = rows[0];
  if (!m) return false;
  let provider;
  try {
    provider = await sendTemplate(m.recipient, m.provider_template_name, m.language, m.variables.components);
  } catch {
    const error = 'Pengiriman WhatsApp gagal';
    await c.query(
      `UPDATE outbound_messages SET attempts=attempts+1,last_error=$2,status=CASE WHEN attempts>=2 THEN 'failed' ELSE 'queued' END,next_attempt_at=now()+interval '30 seconds'*(attempts+1),updated_at=now() WHERE id=$1`,
      [m.id, error],
    );
    if (m.attempts >= 2)
      await enqueueEvent(c, {
        producer: 'notification',
        tenantId: m.tenant_id,
        type: EVENTS.MESSAGE_FAILED,
        data: { message_id: m.id, notification_code: m.notification_code, channel: m.channel, error },
      });
    return true;
  }
  await c.query(
    "UPDATE outbound_messages SET status='sent',provider_message_id=$2,attempts=attempts+1,updated_at=now(),last_error=null WHERE id=$1",
    [m.id, provider],
  );
  return true;
}
exports.dispatch = async ({ db }) => {
  await db.withSystem(statuses);
  for (let i = 0; i < 20; i++) if (!(await db.withSystem(send))) break;
};
