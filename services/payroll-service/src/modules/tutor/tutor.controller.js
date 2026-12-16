'use strict';

const { asyncHandler } = require('@arkela/common');
const service = require('./tutor.service');
exports.download = (deps) =>
  asyncHandler(async (req, res) => res.set('Cache-Control', 'private, no-store').json(await service.download(deps, req)));
exports.earnings = (deps) => asyncHandler(async (req, res) => res.json(await service.earnings(deps, req)));
exports.payslips = (deps) => asyncHandler(async (req, res) => res.json(await service.payslips(deps, req)));
