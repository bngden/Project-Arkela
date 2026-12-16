'use strict';

const repo = require('./quota.repository');
const { errors } = require('@arkela/common');

const { uuidv7 } = require('@arkela/common');
const { ROLES } = require('@arkela/contracts');
const { authorize, access } = require('../invoices/invoices.service');
const contracts = require('../../events/contracts');
exports.balance = (deps, req) =>
  deps.db.withTenant(req.tenantId, async (c) => {
    const args = repo.key(req.tenantId, req.valid.query);
    const contract = await repo.find(c, args);
    if (!contract) throw errors.notFound('Siswa');
    if (req.auth.roles.includes(ROLES.PARENT)) await authorize(deps, req, contract.family_id);
    else access(req, contract.branch_id);
    return repo.read(c, args);
  });
exports.adjust = ({ db }, req) =>
  db.withTenant(req.tenantId, async (c) => {
    const b = req.valid.body;
    const args = repo.key(req.tenantId, b);
    const contract = await repo.find(c, args);
    if (!contract) throw errors.notFound('Siswa');
    access(req, contract.branch_id);
    return contracts.adjust(c, ...args, b.delta, 'adjustment', 'manual', uuidv7(), b.reason, req.auth.userId);
  });
