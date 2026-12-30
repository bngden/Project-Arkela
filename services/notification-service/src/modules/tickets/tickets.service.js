'use strict';

const repo = require('./tickets.repository');
const { errors } = require('@arkela/common');
const { ROLES, assertTransition } = require('@arkela/contracts');

function role(req) {
  if (req.auth.roles.some((r) => [ROLES.OWNER, ROLES.ADMIN].includes(r))) return 'staff';
  if (req.auth.roles.includes(ROLES.PARENT)) return 'parent';
  if (req.auth.roles.includes(ROLES.TUTOR)) return 'tutor';
  return 'other';
}
exports.create = ({ db }, req) =>
  db.withTenant(req.tenantId, async (c) => {
    const result = await repo.create(c, [
      req.tenantId,
      req.auth.userId,
      role(req),
      req.valid.body.category,
      req.valid.body.subject,
    ]);
    return result.rows[0];
  });
exports.list = async ({ db }, req) =>
  db.withTenant(req.tenantId, async (c) => {
    const { cursor, limit } = req.valid.query;
    const staff = role(req) === 'staff';
    const { rows } = await repo.list(c, [req.tenantId, staff ? 'staff' : 'user', req.auth.userId, cursor || null, limit + 1]);
    return { data: rows.slice(0, limit), next_cursor: rows.length > limit ? rows[limit - 1].id : null };
  });
exports.message = async ({ db }, req) =>
  db.withTenant(req.tenantId, async (c) => {
    const found = await repo.find(c, req.tenantId, req.valid.params.id);
    if (!found.rows.length) throw errors.notFound('Tiket');
    const ticket = found.rows[0];
    if (role(req) !== 'staff' && ticket.reporter_user_id !== req.auth.userId) throw errors.forbidden();
    if (['resolved', 'closed'].includes(ticket.status)) throw errors.conflict('Tiket sudah ditutup');
    return (await repo.message(c, [req.tenantId, ticket.id, req.auth.userId, req.valid.body.body])).rows[0];
  });
exports.update = async ({ db }, req) =>
  db.withTenant(req.tenantId, async (c) => {
    const found = await repo.find(c, req.tenantId, req.valid.params.id);
    if (!found.rows.length) throw errors.notFound('Tiket');
    const ticket = found.rows[0];
    const status = req.valid.body.status;
    if (status) assertTransition('ticket', ticket.status, status);
    return (
      await repo.update(c, [
        req.tenantId,
        ticket.id,
        status || null,
        req.valid.body.assigned_to || null,
      ])
    ).rows[0];
  });
exports.messages = async ({ db }, req) =>
  db.withTenant(req.tenantId, async (c) => {
    const found = await repo.find(c, req.tenantId, req.valid.params.id);
    if (!found.rows.length) throw errors.notFound('Tiket');
    if (role(req) !== 'staff' && found.rows[0].reporter_user_id !== req.auth.userId) throw errors.forbidden();
    const { rows } = await repo.messages(c, req.tenantId, req.valid.params.id);
    return { data: rows.map(({ author_user_id: author, ...message }) => ({ ...message, mine: author === req.auth.userId })) };
  });
