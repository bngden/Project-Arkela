'use strict';

const { z } = require('zod');

/**
 * Skema validasi modul "contracts" — CRM & Contract Service.
 * Skema zod untuk body/query/params endpoint modul ini; dipakai validate() di routes.
 */
const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, 'Tanggal tidak valid.');
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/);
const timeInSeconds = (value) => value.split(':').reduce((total, part) => total * 60 + Number(part), 0);
const scheduleItem = z.object({
  weekday: z.number().int().min(0).max(6),
  start_time: time,
  end_time: time,
}).strict().refine((item) => timeInSeconds(item.end_time) > timeInSeconds(item.start_time), {
  path: ['end_time'], message: 'Waktu selesai harus sesudah waktu mulai.',
});

const createContractSchema = z.object({
  branch_id: uuid,
  family_id: uuid,
  student_ids: z.array(uuid).min(1).max(50),
  package_id: uuid,
  subject_ids: z.array(uuid).min(1).max(50),
  lead_id: uuid.optional(),
  trial_id: uuid.optional(),
  tutor_id: uuid.nullable().optional(),
  mode: z.enum(['home_visit', 'branch', 'online']),
  family_address_id: uuid.nullable().optional(),
  room_id: uuid.nullable().optional(),
  meeting_url: z.string().url().max(2000).nullable().optional(),
  schedule_type: z.enum(['fixed', 'tentative']),
  schedule: z.array(scheduleItem).max(7).default([]),
  schedule_preference: z.string().trim().max(2000).nullable().optional(),
  start_date: date,
  end_date: date.nullable().optional(),
  custom_price_per_session: z.number().int().nonnegative().nullable().optional(),
  custom_price_reason: z.string().trim().min(1).max(2000).nullable().optional(),
}).strict()
  .refine((value) => value.mode !== 'home_visit' || Boolean(value.family_address_id), {
    path: ['family_address_id'], message: 'Alamat keluarga wajib untuk mode home_visit.',
  })
  .refine((value) => value.mode !== 'branch' || Boolean(value.room_id), {
    path: ['room_id'], message: 'Ruangan wajib untuk mode branch.',
  })
  .refine((value) => value.mode !== 'online' || Boolean(value.meeting_url), {
    path: ['meeting_url'], message: 'Tautan pertemuan wajib untuk mode online.',
  })
  .refine((value) => value.schedule_type !== 'fixed' || value.schedule.length > 0, {
    path: ['schedule'], message: 'Jadwal wajib diisi untuk schedule_type fixed.',
  })
  .refine((value) => value.custom_price_per_session === undefined
    || value.custom_price_per_session === null || Boolean(value.custom_price_reason), {
    path: ['custom_price_reason'], message: 'Alasan wajib jika harga berbeda dari paket.',
  })
  .refine((value) => !value.end_date || value.end_date >= value.start_date, {
    path: ['end_date'], message: 'end_date harus sama atau setelah start_date.',
  });

const listContractsQuerySchema = z.object({
  status: z.enum(['draft', 'open', 'tentative', 'active', 'paused', 'completed', 'cancelled']).optional(),
  branch_id: uuid.optional(),
  tutor_id: uuid.optional(),
  cursor: z.string().max(512).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict();

const contractParamsSchema = z.object({ id: uuid }).strict();

const updateContractSchema = z.object({
  tutor_id: uuid.optional(),
  price_per_session: z.number().int().nonnegative().optional(),
  reason: z.string().trim().min(1).max(2000),
  effective_from: date.optional(),
}).strict()
  .refine((value) => value.tutor_id !== undefined || value.price_per_session !== undefined, {
    message: 'Minimal tentor atau harga harus diubah.',
  })
  .refine((value) => value.tutor_id === undefined || Boolean(value.effective_from), {
    path: ['effective_from'], message: 'effective_from wajib saat tentor diubah.',
  });

const cancelContractSchema = z.object({
  reason: z.string().trim().min(1).max(2000),
}).strict();

module.exports = {
  createContractSchema, listContractsQuerySchema, contractParamsSchema,
  updateContractSchema, cancelContractSchema,
};
