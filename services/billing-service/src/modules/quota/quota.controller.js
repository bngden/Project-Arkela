'use strict';

const { asyncHandler } = require('@arkela/common');
const service = require('./quota.service');
exports.balance = (deps) => asyncHandler(async (req, res) => res.json(await service.balance(deps, req)));
exports.adjust = (deps) => asyncHandler(async (req, res) => res.json(await service.adjust(deps, req)));
