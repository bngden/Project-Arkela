'use strict';

const { asyncHandler } = require('@arkela/common');
const service = require('./periods.service');
exports.list = (deps) => asyncHandler(async (req, res) => res.json(await service.list(deps, req)));
exports.detail = (deps) => asyncHandler(async (req, res) => res.json(await service.detail(deps, req)));
exports.close = (deps) => asyncHandler(async (req, res) => res.json(await service.close(deps, req)));
exports.approve = (deps) => asyncHandler(async (req, res) => res.json(await service.approve(deps, req)));
exports.transfer = (deps) => asyncHandler(async (req, res) => res.json(await service.transfer(deps, req)));
exports.adjust = (deps) => asyncHandler(async (req, res) => res.json(await service.adjust(deps, req)));
