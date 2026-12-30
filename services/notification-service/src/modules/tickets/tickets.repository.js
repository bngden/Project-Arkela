'use strict';

exports.create = (c, args) =>
  c.query(
    `INSERT INTO tickets(tenant_id,reporter_user_id,reporter_role,category,subject)
     VALUES($1,$2,$3,$4,$5) RETURNING *`,
    args,
  );
exports.find = (c, tenantId, id) =>
  c.query('SELECT * FROM tickets WHERE tenant_id=$1 AND id=$2', [tenantId, id]);
exports.list = (c, args) => c.query(
  `SELECT * FROM tickets WHERE tenant_id=$1 AND ($2='staff' OR reporter_user_id=$3)
   AND ($4::uuid IS NULL OR created_at<(SELECT created_at FROM tickets WHERE tenant_id=$1 AND id=$4))
   ORDER BY created_at DESC LIMIT $5`,
  args,
);
exports.message = (c, args) =>
  c.query(
    `INSERT INTO ticket_messages(tenant_id,ticket_id,author_user_id,body)
     VALUES($1,$2,$3,$4) RETURNING *`,
    args,
  );
exports.update = (c, args) =>
  c.query(
    `UPDATE tickets SET status=coalesce($3,status),assigned_to=coalesce($4,assigned_to),
     first_response_at=coalesce(first_response_at,case when $3='in_progress' then now() else null end),
     updated_at=now() WHERE tenant_id=$1 AND id=$2 RETURNING *`,
    args,
  );
exports.messages = (c, tenantId, ticketId) =>
  c.query('SELECT id, author_user_id, body, created_at FROM ticket_messages WHERE tenant_id=$1 AND ticket_id=$2 ORDER BY created_at LIMIT 500', [tenantId, ticketId]);
