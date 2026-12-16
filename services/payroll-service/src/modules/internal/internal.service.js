'use strict';

const repo = require('./internal.repository');
const { errors } = require('@arkela/common');
function report(fn) {
  return ({ db }, req) =>
    db.withTenant(req.tenantId, async (c) => {
      const { branch_id, period } = req.valid.query;
      if (!req.tenantId) throw errors.forbidden();
      return (await fn(c, [req.tenantId, branch_id, period])).rows;
    });
}
exports.payroll = report(repo.payroll);
