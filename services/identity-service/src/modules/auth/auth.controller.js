'use strict';

const { asyncHandler } = require('@arkela/common');

/** Lapisan HTTP modul auth. */
function createAuthController(service) {
  return {
    login: asyncHandler(async (req, res) => {
      const { email, password, device_label: deviceLabel } = req.valid.body;
      const result = await service.login({ tenantId: req.tenantId, email, password, deviceLabel, ip: req.ip, userAgent: req.get('User-Agent') });
      res.json(result);
    }),
    refresh: asyncHandler(async (req, res) => {
      res.json(await service.refresh({ refreshToken: req.valid.body.refresh_token, ip: req.ip, userAgent: req.get('User-Agent') }));
    }),
    logout: asyncHandler(async (req, res) => {
      await service.logout({ userId: req.auth.userId, refreshToken: req.valid.body.refresh_token, allDevices: req.valid.body.all_devices });
      res.status(204).end();
    }),
    me: asyncHandler(async (req, res) => {
      res.json(await service.me(req.auth.userId));
    }),
  };
}

module.exports = { createAuthController };
