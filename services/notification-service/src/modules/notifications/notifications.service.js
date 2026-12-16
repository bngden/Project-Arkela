'use strict';

const repo = require('./notifications.repository');
const { errors } = require('@arkela/common');

function run({ db }, { tenantId, auth }, fn) {
  if (!tenantId || !auth.userId) throw errors.forbidden();
  return db.withTenant(tenantId, (c) => fn(c, [tenantId, auth.userId]));
}
exports.list = (deps, req) =>
  run(deps, req, async (c, args) => {
    const { cursor, limit } = req.valid.query;
    const { rows } = await repo.list(c, ...args, cursor, limit + 1);
    return { data: rows.slice(0, limit), next_cursor: rows.length > limit ? rows[limit - 1].id : null };
  });
exports.read = (deps, req) =>
  run(deps, req, async (c, args) => {
    const { rows } = await repo.read(c, ...args, req.valid.params.id);
    if (!rows.length) throw errors.notFound('Notifikasi');
    return rows[0];
  });
