'use strict';

const { z } = require('zod');
const { ROLES } = require('@arkela/contracts');
const { phoneSchema } = require('../../phone');

/** Peran yang boleh dibuat service lain lewat /internal/users (bukan super_admin / admin). */
const CREATABLE_ROLES = [ROLES.OWNER, ROLES.TUTOR, ROLES.PARENT, ROLES.STUDENT];

const phone = phoneSchema;

const createUserBody = z
  .object({
    full_name: z.string().trim().min(1).max(120),
    email: z.string().trim().toLowerCase().email().max(160).optional(),
    phone: phone.optional(),
    role: z.enum(CREATABLE_ROLES),
  })
  .refine((b) => b.email || b.phone, { message: 'email atau phone wajib diisi' });

module.exports = { createUserBody, CREATABLE_ROLES };
