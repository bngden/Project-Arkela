'use strict';

const { z } = require('zod');
const { statusesOf } = require('@arkela/contracts');
const { phoneSchema } = require('../../phone');

const uuid = z.string().uuid();
const idParams = z.object({ id: uuid });
const gender = z.enum(['male', 'female']);
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'format HH:MM');
const districts = z.array(z.string().trim().min(1).max(80)).max(50).transform((a) => [...new Set(a.map((d) => d.toLowerCase()))]);

const listQuery = z.object({
  status: z.enum(statusesOf('tutor')).optional(),
  subject_id: uuid.optional(),
  level_id: uuid.optional(),
  district: z.string().trim().min(1).max(80).toLowerCase().optional(),
  q: z.string().trim().min(1).max(80).optional(),
  cursor: uuid.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const point = {
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
};

const createBody = z.object({
  full_name: z.string().trim().min(1).max(120),
  gender,
  phone: phoneSchema,
  email: z.string().trim().toLowerCase().email().max(160).optional(),
  tier_id: uuid.optional(),
  domicile_address: z.string().trim().max(500).optional(),
  service_districts: districts.default([]),
  bank_name: z.string().trim().max(60).optional(),
  bank_account: z.string().trim().min(5).max(40).optional(),
  nik: z.string().trim().regex(/^\d{16}$/, 'NIK 16 digit').optional(),
});

const updateBody = z
  .object({
    full_name: z.string().trim().min(1).max(120).optional(),
    gender: gender.optional(),
    email: z.string().trim().toLowerCase().email().max(160).nullable().optional(),
    tier_id: uuid.nullable().optional(),
    domicile_address: z.string().trim().max(500).nullable().optional(),
    domicile_point: z.object(point).nullable().optional(),
    service_districts: districts.optional(),
    bank_name: z.string().trim().max(60).nullable().optional(),
    bank_account: z.string().trim().min(5).max(40).nullable().optional(),
    nik: z.string().trim().regex(/^\d{16}$/, 'NIK 16 digit').nullable().optional(),
  })
  .refine((b) => Object.keys(b).length > 0, { message: 'minimal satu field yang diubah' });

const statusBody = z.object({
  status: z.enum(statusesOf('tutor')),
  reason: z.string().trim().max(500).optional(),
});

const competenciesBody = z.object({
  competencies: z
    .array(z.object({ subject_id: uuid, level_id: uuid }))
    .max(200)
    .transform((list) => [...new Map(list.map((c) => [`${c.subject_id}:${c.level_id}`, c])).values()]),
});

const availabilitiesBody = z
  .object({
    availabilities: z
      .array(z.object({ weekday: z.number().int().min(0).max(6), start_time: hhmm, end_time: hhmm }))
      .max(70),
    unavailable_dates: z
      .array(z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), { message: 'tanggal tidak valid' }),
        reason: z.string().trim().max(200).optional(),
      }))
      .max(366)
      .optional(),
  })
  .superRefine((b, ctx) => {
    const byDay = new Map();
    b.availabilities.forEach((a, i) => {
      if (a.start_time >= a.end_time) ctx.addIssue({ code: 'custom', path: ['availabilities', i], message: 'jam selesai harus setelah jam mulai' });
      byDay.set(a.weekday, [...(byDay.get(a.weekday) || []), { ...a, i }]);
    });
    for (const list of byDay.values()) {
      list.sort((x, y) => x.start_time.localeCompare(y.start_time));
      for (let k = 1; k < list.length; k += 1) {
        if (list[k].start_time < list[k - 1].end_time) ctx.addIssue({ code: 'custom', path: ['availabilities', list[k].i], message: 'rentang waktu pada hari yang sama saling tumpang tindih' });
      }
    }
  });

module.exports = { idParams, listQuery, createBody, updateBody, statusBody, competenciesBody, availabilitiesBody };
