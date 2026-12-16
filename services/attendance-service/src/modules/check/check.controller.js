'use strict';


/**
 * Lapisan HTTP modul "check" — Attendance & Session Service.
 * Baca req.valid / req.params / req.auth, panggil service, kirim respons JSON.
 * Jangan menulis SQL atau logika bisnis di sini. Bungkus handler dengan asyncHandler().
 */
const { asyncHandler, errors } = require('@arkela/common');
const service = require('./check.service');
const { createStorage } = require('../../integrations/storage');

function buildController(deps) {
  const storage = deps.storage || (deps.config?.storage ? createStorage(deps.config.storage) : null);
  return {
    checkIn: asyncHandler(async (req, res) => {
      if (!storage) throw errors.of('SERVICE_UNAVAILABLE', 'Object storage belum dikonfigurasi.');
      const result = await service.checkIn(deps, {
        tenantId: req.tenantId, sessionId: req.valid.params.id, tutorId: req.auth.userId,
        requestId: req.id || req.get('X-Request-Id'), body: req.valid.body, storage,
      });
      res.status(201).json(result);
    }),
    checkOut: asyncHandler(async (req, res) => {
      const result = await service.checkOut(deps, {
        tenantId: req.tenantId, sessionId: req.valid.params.id, tutorId: req.auth.userId,
        requestId: req.id || req.get('X-Request-Id'), body: req.valid.body,
      });
      res.json(result);
    }),
    submitReport: asyncHandler(async (req, res) => {
      const result = await service.submitReport(deps, {
        tenantId: req.tenantId, sessionId: req.valid.params.id, tutorId: req.auth.userId,
        requestId: req.id || req.get('X-Request-Id'), body: req.valid.body,
      });
      res.status(201).json(result);
    }),
    updateReport: asyncHandler(async (req, res) => {
      const result = await service.updateReport(deps, {
        tenantId: req.tenantId, sessionId: req.valid.params.id, tutorId: req.auth.userId,
        body: req.valid.body,
      });
      res.json(result);
    }),
  };
}

module.exports = { buildController };
