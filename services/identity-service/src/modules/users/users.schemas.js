'use strict';

const { z } = require('zod');
const { PERMISSIONS } = require('@arkela/contracts');
const { phoneSchema } = require('../../phone');

const PERMISSION_CODES = Object.values(PERMISSIONS);

const idParams = z.object({ id: z.string().uuid() });

const permissions = z.array(z.enum(PERMISSION_CODES)).max(PERMISSION_CODES.length).transform((a) => [...new Set(a)]);
const branchIds = z.array(z.string().uuid()).max(100).transform((a) => [...new Set(a)]);

const listQuery = z.object({
  status: z.enum(['invited', 'active', 'suspended', 'deactivated']).optional(),
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

/** Undangan staf = peran admin. Nomor WhatsApp wajib karena tautan aktivasi dikirim lewat event (butuh phone). */
const inviteBody = z.object({
  full_name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().email().max(160),
  phone: phoneSchema,
  permissions: permissions.default([]),
  branch_ids: branchIds.default([]),
});

/** Peran yang dapat ditetapkan Owner ke staf; Owner tidak dapat dibuat/dicabut lewat endpoint ini. */
const rolesBody = z.object({
  roles: z.array(z.literal('admin')).min(1).max(1),
  permissions,
});

const branchesBody = z.object({ branch_ids: branchIds });

module.exports = { PERMISSION_CODES, idParams, listQuery, inviteBody, rolesBody, branchesBody };
