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
async function send(c, bot, storage) {
  const { rows } = bot
    ? await c.query(
        `SELECT m.* FROM outbound_messages m
JOIN telegram_links l ON l.tenant_id=m.tenant_id
 AND l.subject_type=CASE WHEN m.notification_code='N-13' THEN 'tutor' ELSE 'family' END
 AND l.subject_id::text=CASE WHEN m.notification_code='N-13' THEN m.variables->>'tutor_id' ELSE m.variables->>'family_id' END
 AND l.chat_id::text=m.recipient AND l.user_id=m.recipient_user_id
 AND l.bot_id::text=m.variables->>'bot_id' AND l.bot_id::text=$1
WHERE m.channel='telegram' AND m.status='queued' AND m.next_attempt_at<=now() AND (NOT l.demo OR $2::boolean)
ORDER BY m.created_at,m.id LIMIT 1 FOR UPDATE OF m SKIP LOCKED FOR SHARE OF l`,
        [bot.id, process.env.NODE_ENV !== 'production'],
      )
    : await c.query(`SELECT m.*,tpl.provider_template_name,tpl.language FROM outbound_messages m
JOIN LATERAL (SELECT * FROM message_templates WHERE (tenant_id=m.tenant_id OR tenant_id IS NULL) AND channel=m.channel AND code=m.template_code ORDER BY tenant_id NULLS LAST LIMIT 1) tpl ON true
WHERE m.channel='whatsapp' AND m.status='queued' AND m.next_attempt_at<=now() AND m.broadcast_id IS NULL AND tpl.is_active AND tpl.provider_template_name IS NOT NULL
ORDER BY m.priority,m.created_at LIMIT 1 FOR UPDATE OF m SKIP LOCKED`);
  const m = rows[0];
  if (!m) return false;
  let provider;
  try {
    const document = bot && m.variables.document_id ? await require('./documents/attachment').download(storage, m) : null;
    if (document?.waiting) {
      await c.query("UPDATE outbound_messages SET next_attempt_at=now()+interval '5 seconds' WHERE id=$1", [m.id]);
      return true;
    }
    provider = bot
      ? ['telegram', bot.id, m.recipient, await bot.api.send(m.recipient, m.variables.text, m.variables.checkout, document)].join(':')
      : await sendTemplate(m.recipient, m.provider_template_name, m.language, m.variables.components);
  } catch {
    const error = bot ? 'Pengiriman Telegram gagal' : 'Pengiriman WhatsApp gagal';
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
exports.dispatch = async ({ db, config, getTelegramBot = require('./integrations/local-bot').getBot }) => {
  await db.withSystem(statuses);
  for (let i = 0; i < 20; i++) if (!(await db.withSystem(send))) break;
  const bot = await getTelegramBot();
  if (bot) for (let i = 0; i < 20; i++) if (!(await db.withSystem((c) => send(c, bot, config?.storage)))) break;
};
