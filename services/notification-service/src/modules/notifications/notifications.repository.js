'use strict';

exports.list = (c, t, u, id, limit) =>
  c.query(
    `SELECT * FROM notifications WHERE tenant_id=$1 AND user_id=$2
AND ($3::uuid IS NULL OR (created_at,id)<(SELECT created_at,id FROM notifications WHERE tenant_id=$1 AND user_id=$2 AND id=$3))
ORDER BY created_at DESC,id DESC LIMIT $4`,
    [t, u, id, limit],
  );
exports.read = (c, t, u, id) =>
  c.query('UPDATE notifications SET read_at=coalesce(read_at,now()) WHERE tenant_id=$1 AND user_id=$2 AND id=$3 RETURNING *', [t, u, id]);
