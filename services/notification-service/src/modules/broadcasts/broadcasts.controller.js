'use strict';

const { asyncHandler } = require('@arkela/common');
const service = require('./broadcasts.service');
exports.create = (deps) => asyncHandler(async (req, res) => res.status(201).json(await service.create(deps, req)));
exports.report = (deps) => asyncHandler(async (req, res) => res.json(await service.report(deps, req)));
