'use strict';

const { asyncHandler } = require('@arkela/common');
const service = require('./invoices.service');
exports.list = (deps) => asyncHandler(async (req, res) => res.json(await service.list(deps, req)));
exports.detail = (deps) =>
  asyncHandler(async (req, res) => res.set('Cache-Control', 'private, no-store').json(await service.detail(deps, req)));
exports.create = (deps) => asyncHandler(async (req, res) => res.json(await service.create(deps, req)));
exports.item = (deps) => asyncHandler(async (req, res) => res.json(await service.item(deps, req)));
exports.issue = (deps) => asyncHandler(async (req, res) => res.json(await service.issue(deps, req)));
exports.cancel = (deps) => asyncHandler(async (req, res) => res.json(await service.cancel(deps, req)));
