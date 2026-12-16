'use strict';

const { asyncHandler } = require('@arkela/common');

/** Lapisan HTTP modul auth. */
function createAuthController(service) {
  return {
    login: asyncHandler(async (req, res) => {
      const { email, password, device_label: deviceLabel, totp_code: totpCode } = req.valid.body;
      const result = await service.login({ tenantId: req.tenantId, email, password, deviceLabel, totpCode, ip: req.ip, userAgent: req.get('User-Agent') });
      res.json(result);
    }),
    requestOtp: asyncHandler(async (req, res) => {
      await service.requestOtp({ tenantId: req.tenantId, phone: req.valid.body.phone, requestId: req.id });
      // Selalu 202 dengan isi yang sama, terlepas dari nomor terdaftar atau tidak.
      res.status(202).json({ message: 'Jika nomor terdaftar, kode OTP akan dikirim melalui WhatsApp.' });
    }),
    verifyOtp: asyncHandler(async (req, res) => {
      const { phone, code, device_label: deviceLabel } = req.valid.body;
      res.json(await service.verifyOtp({ tenantId: req.tenantId, phone, code, deviceLabel, ip: req.ip, userAgent: req.get('User-Agent') }));
    }),
    consumeMagicLink: asyncHandler(async (req, res) => {
      const { token, device_label: deviceLabel } = req.valid.body;
      res.json(await service.consumeMagicLink({ tenantId: req.tenantId, token, deviceLabel, ip: req.ip, userAgent: req.get('User-Agent') }));
    }),
    issueFamilyMagicLink: asyncHandler(async (req, res) => {
      res.status(202).json(await service.issueFamilyMagicLink({ tenantId: req.tenantId, userId: req.valid.params.id, requestId: req.id }));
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
