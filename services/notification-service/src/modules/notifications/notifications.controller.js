'use strict';

const { asyncHandler } = require('@arkela/common');
const service = require('./notifications.service');
exports.list = (deps) => asyncHandler(async (req, res) => res.json(await service.list(deps, req)));
exports.read = (deps) => asyncHandler(async (req, res) => res.json(await service.read(deps, req)));
