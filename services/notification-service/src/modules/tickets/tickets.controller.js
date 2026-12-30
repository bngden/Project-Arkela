'use strict';

const { asyncHandler } = require('@arkela/common');
const service = require('./tickets.service');
exports.create = (deps) => asyncHandler(async (req, res) => res.status(201).json(await service.create(deps, req)));
exports.list = (deps) => asyncHandler(async (req, res) => res.json(await service.list(deps, req)));
exports.message = (deps) => asyncHandler(async (req, res) => res.status(201).json(await service.message(deps, req)));
exports.update = (deps) => asyncHandler(async (req, res) => res.json(await service.update(deps, req)));
exports.messages = (deps) => asyncHandler(async (req, res) => res.json(await service.messages(deps, req)));
