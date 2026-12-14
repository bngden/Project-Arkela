'use strict';

const { asyncHandler } = require('@arkela/common');
const service = require('./payments.service');

for (const name of ['manual', 'intent', 'webhook'])
  exports[name] = (deps) => asyncHandler(async (req, res) => res.json(await service[name](deps, req)));
exports.pay = (deps) => asyncHandler(async (req, res) => res.redirect(303, (await service.pay(deps, req)).redirect_url));
