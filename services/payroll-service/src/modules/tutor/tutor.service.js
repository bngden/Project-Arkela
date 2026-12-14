'use strict';

const repo = require('./tutor.repository');
const { errors } = require('@arkela/common');

function own(fn) {
  return async ({ internal, db }, req) => {
    const { tutor_id, limit, cursor } = req.valid.query;
    const profile = await internal.get('masterdata', '/internal/tutors/' + tutor_id, { tenantId: req.tenantId });
    if (!profile?.user_id || profile.user_id !== req.auth.userId) throw errors.forbidden();
    const { rows } = await db.withTenant(req.tenantId, (c) => fn(c, [req.tenantId, tutor_id], cursor, limit));
    if (!limit) return rows[0];
    return { data: rows.slice(0, limit), next_cursor: rows.length > limit ? rows[limit - 1].id : null };
  };
}
exports.earnings = own(repo.earnings);
exports.payslips = own(repo.payslips);
