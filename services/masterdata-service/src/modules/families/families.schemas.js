'use strict';

const { z } = require('zod');
const { phoneSchema } = require('../../phone');

const uuid = z.string().uuid();
const idParams = z.object({ id: uuid });

const listQuery = z.object({
  q: z.string().trim().min(1).max(80).optional(),
  cursor: uuid.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

/** Pin manual dipakai bila geocoding Google gagal (SRS Tabel 10.1). */
const pin = z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) });

const address = z.object({
  label: z.string().trim().min(1).max(40).default('Rumah'),
  address_text: z.string().trim().min(5).max(500),
  district: z.string().trim().min(1).max(80).optional(),
  city: z.string().trim().min(1).max(80).optional(),
  place_id: z.string().trim().min(1).max(255).optional(),
  pin: pin.optional(),
  is_default: z.boolean().optional(),
});

const createFamilyBody = z.object({
  name: z.string().trim().min(1).max(120),
  primary_phone: phoneSchema,
  email: z.string().trim().toLowerCase().email().max(160).optional(),
  lead_source: z.string().trim().max(30).optional(),
  wa_opt_in: z.boolean().default(true),
  // Persetujuan data pribadi (UU PDP) wajib dicentang saat pendaftaran keluarga.
  consent: z.literal(true, { errorMap: () => ({ message: 'Persetujuan pemrosesan data pribadi (UU PDP) wajib.' }) }),
  addresses: z.array(address).max(10).default([]),
});

const createStudentBody = z.object({
  family_id: uuid,
  full_name: z.string().trim().min(1).max(120),
  gender: z.enum(['male', 'female']).optional(),
  birth_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(d) <= new Date(), { message: 'tanggal lahir tidak valid' }).optional(),
  school: z.string().trim().max(120).optional(),
  level_id: uuid.optional(),
  grade: z.string().trim().max(20).optional(),
  pedagogical_profile: z.record(z.unknown()).default({}),
  medical_notes: z.string().trim().max(2000).optional(),
});

const updateStudentBody = z
  .object({
    full_name: z.string().trim().min(1).max(120).optional(),
    gender: z.enum(['male', 'female']).nullable().optional(),
    birth_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    school: z.string().trim().max(120).nullable().optional(),
    level_id: uuid.nullable().optional(),
    grade: z.string().trim().max(20).nullable().optional(),
    pedagogical_profile: z.record(z.unknown()).optional(),
    medical_notes: z.string().trim().max(2000).nullable().optional(),
    status: z.enum(['active', 'inactive', 'alumni']).optional(),
  })
  .refine((b) => Object.keys(b).length > 0, { message: 'minimal satu field yang diubah' });

module.exports = { idParams, listQuery, address, createFamilyBody, createStudentBody, updateStudentBody };
