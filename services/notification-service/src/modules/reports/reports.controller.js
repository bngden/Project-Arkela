'use strict';

const { asyncHandler } = require('@arkela/common');
const service = require('./reports.service');
exports.summary = (deps) => asyncHandler(async (req, res) => res.json(await service.summary(deps, req)));
exports.exportCreate = (deps) => asyncHandler(async (req, res) => res.status(202).json(await service.exportCreate(deps, req)));
exports.exportGet = (deps) => asyncHandler(async (req, res) => res.json(await service.exportGet(deps, req)));
