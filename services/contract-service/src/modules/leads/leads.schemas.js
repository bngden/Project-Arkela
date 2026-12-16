'use strict';

const { z } = require('zod');

/**
 * Skema validasi modul "leads" — CRM & Contract Service.
 * Skema zod untuk body/query/params endpoint modul ini; dipakai validate() di routes.
 */
const uuid = z.string().uuid();
const phone = z.string().trim().min(7).max(20).regex(/^[+\d().\-\s]+$/, 'Nomor WhatsApp tidak valid.');
const optionalText = (max) => z.string().trim().max(max).nullable().optional();

const leadFields = {
  parent_name: z.string().trim().min(1).max(120),
  phone,
  email: z.string().trim().email().max(160).nullable().optional(),
  student_name: optionalText(120),
  level_text: optionalText(60),
  subjects_text: optionalText(200),
  branch_id: uuid.nullable().optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
};

const createPublicLeadSchema = z.object({
  ...leadFields,
  captcha_token: z.string().trim().min(1).max(4096),
}).strict();
const createManualLeadSchema = z.object({
  ...leadFields,
  source: z.enum(['instagram', 'facebook_ads', 'referral', 'walk_in', 'other']),
}).strict();

const listLeadsQuerySchema = z.object({
  branch_id: uuid.optional(),
  source: z.enum(['website', 'instagram', 'facebook_ads', 'referral', 'walk_in', 'other']).optional(),
  status: z.enum(['new', 'contacted', 'trial', 'negotiation', 'converted', 'lost']).optional(),
  cursor: z.string().max(512).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict();

const updateLeadParamsSchema = z.object({ id: uuid }).strict();
const updateLeadSchema = z.object({
  status: z.enum(['new', 'contacted', 'trial', 'negotiation', 'converted', 'lost']).optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
  lost_reason: z.string().trim().min(1).max(5000).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: 'Minimal satu field harus diubah.' })
  .refine((value) => value.status !== 'lost' || Boolean(value.lost_reason), { message: 'lost_reason wajib saat prospek berstatus lost.' })
  .refine((value) => !value.lost_reason || value.status === 'lost', { message: 'lost_reason hanya dapat dikirim saat status diubah menjadi lost.' });

module.exports = { createPublicLeadSchema, createManualLeadSchema, listLeadsQuerySchema, updateLeadParamsSchema, updateLeadSchema };
