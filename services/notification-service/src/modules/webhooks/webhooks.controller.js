'use strict';

const { asyncHandler } = require('@arkela/common');
const service = require('./webhooks.service');

exports.challenge = () => asyncHandler(async (req, res) => res.type('text').send(service.challenge(req.valid.query)));
exports.receive = (deps) => asyncHandler(async (req, res) => res.json(await service.receive(deps, req)));
