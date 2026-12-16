'use strict';

exports.create = (c, args) =>
  c.query(
    `INSERT INTO broadcasts(tenant_id,template_code,category,segment,scheduled_at,status,created_by)
     VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    args,
  );
exports.find = (c, tenantId, id) =>
  c.query('SELECT * FROM broadcasts WHERE tenant_id=$1 AND id=$2', [tenantId, id]);
exports.recipients = (c, tenantId, broadcastId) =>
  c.query(
    `SELECT br.*,om.status,om.attempts,om.last_error,om.provider_message_id
     FROM broadcast_recipients br LEFT JOIN outbound_messages om ON om.id=br.message_id
     WHERE br.tenant_id=$1 AND br.broadcast_id=$2 ORDER BY br.recipient`,
    [tenantId, broadcastId],
  );
