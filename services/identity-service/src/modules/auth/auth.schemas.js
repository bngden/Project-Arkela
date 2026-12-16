'use strict';

const { z } = require('zod');
const { phoneSchema } = require('../../phone');

const loginBody = z.object({
  email: z.string().trim().toLowerCase().email().max(160),
  password: z.string().min(1).max(200),
  device_label: z.string().max(120).optional(),
  totp_code: z.string().regex(/^\d{6}$/, 'Kode TOTP 6 digit').optional(),
});

const refreshBody = z.object({
  refresh_token: z.string().min(20).max(200),
});

const logoutBody = z.object({
  refresh_token: z.string().min(20).max(200).optional(),
  all_devices: z.boolean().optional().default(false),
});

const otpRequestBody = z.object({ phone: phoneSchema });

const otpVerifyBody = z.object({
  phone: phoneSchema,
  code: z.string().regex(/^\d{6}$/, 'Kode OTP 6 digit'),
  device_label: z.string().max(120).optional(),
});

const magicLinkConsumeBody = z.object({
  token: z.string().min(20).max(200),
  device_label: z.string().max(120).optional(),
});

const userIdParams = z.object({ id: z.string().uuid() });

module.exports = { loginBody, refreshBody, logoutBody, otpRequestBody, otpVerifyBody, magicLinkConsumeBody, userIdParams };
