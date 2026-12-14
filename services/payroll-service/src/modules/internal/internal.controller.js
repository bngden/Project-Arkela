'use strict';

const { asyncHandler } = require('@arkela/common');
const service = require('./internal.service');
exports.payroll = (deps) => asyncHandler(async (req, res) => res.json(await service.payroll(deps, req)));
