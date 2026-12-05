'use strict';

const { z } = require('zod');

const loginBody = z.object({
  email: z.string().trim().toLowerCase().email().max(160),
  password: z.string().min(1).max(200),
  device_label: z.string().max(120).optional(),
});

const refreshBody = z.object({
  refresh_token: z.string().min(20).max(200),
});

const logoutBody = z.object({
  refresh_token: z.string().min(20).max(200).optional(),
  all_devices: z.boolean().optional().default(false),
});

module.exports = { loginBody, refreshBody, logoutBody };
