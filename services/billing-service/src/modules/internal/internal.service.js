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
exports.revenue = report(repo.revenue);
exports.quota = report(repo.quota);
exports.migrate = ({ db }, req) =>
  db.withTenant(req.tenantId, async (c) => {
    const b = req.valid.body;
    const args = [req.tenantId, b.contract_id, b.student_id];
    if (!(await repo.lock(c, args))) throw errors.notFound('Kontrak');
    const prior = await repo.imported(c, args);
    if (prior) {
      if (prior.ref_id === b.import_id && prior.delta === b.balance) return prior;
      throw errors.conflict('Kuota sudah diimpor');
    }
    return require('../../events/contracts').adjust(c, ...args, b.balance, 'migration', 'import', b.import_id);
  });
