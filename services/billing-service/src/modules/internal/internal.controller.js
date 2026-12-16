'use strict';

const { asyncHandler } = require('@arkela/common');
const service = require('./internal.service');
exports.revenue = (deps) => asyncHandler(async (req, res) => res.json(await service.revenue(deps, req)));
exports.quota = (deps) => asyncHandler(async (req, res) => res.json(await service.quota(deps, req)));
exports.migrate = (deps) => asyncHandler(async (req, res) => res.json(await service.migrate(deps, req)));
