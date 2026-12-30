'use strict';

const { z } = require('zod');
const { phoneSchema } = require('../../phone');

const uuid = z.string().uuid();
const idParams = z.object({ id: uuid });
const userParams = z.object({ userId: uuid });

/** subject_ids: "id1,id2" atau berulang (?subject_ids=a&subject_ids=b). */
const idList = z
  .union([z.string(), z.array(z.string())])
  .transform((v) => (Array.isArray(v) ? v : v.split(',')).map((s) => s.trim()).filter(Boolean))
  .pipe(z.array(uuid).min(1).max(20));

const eligibleQuery = z.object({
  subject_ids: idList,
  level_id: uuid.optional(), // kontrak belum menyimpan jenjang; tanpa level_id cocokkan mapel di jenjang apa pun
  gender: z.enum(['male', 'female']).optional(),
  district: z.string().trim().min(1).max(80).toLowerCase().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

const student = z.object({
  full_name: z.string().trim().min(1).max(120),
  gender: z.enum(['male', 'female']).optional(),
  birth_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  school: z.string().trim().max(120).optional(),
  level_id: uuid.optional(),
  grade: z.string().trim().max(20).optional(),
});

const address = z.object({
  label: z.string().trim().min(1).max(40).default('Rumah'),
  address_text: z.string().trim().min(5).max(500),
  district: z.string().trim().min(1).max(80).optional(),
  city: z.string().trim().min(1).max(80).optional(),
  place_id: z.string().trim().min(1).max(255).optional(),
  pin: z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }).optional(),
});

/** Konversi prospek (CRM) -> keluarga + siswa; idempoten berdasarkan lead_id. */
const familyWithStudentsBody = z.object({
  lead_id: uuid,
  name: z.string().trim().min(1).max(120),
  primary_phone: phoneSchema,
  email: z.string().trim().toLowerCase().email().max(160).optional(),
  lead_source: z.string().trim().max(30).optional(),
  wa_opt_in: z.boolean().default(true),
  address: address.optional(),
  students: z.array(student).min(1).max(10),
});

module.exports = { idParams, userParams, eligibleQuery, familyWithStudentsBody };
