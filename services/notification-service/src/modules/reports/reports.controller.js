'use strict';

const { asyncHandler } = require('@arkela/common');
const service = require('./reports.service');
exports.summary = (deps) => asyncHandler(async (req, res) => res.json(await service.summary(deps, req)));
