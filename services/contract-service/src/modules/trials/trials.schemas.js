'use strict';

const { z } = require('zod');

const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, 'Tanggal tidak valid.');
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/, 'Waktu harus berformat HH:MM atau HH:MM:SS.');
const timeInSeconds = (value) => value.split(':').reduce((total, part) => total * 60 + Number(part), 0);

const createTrialSchema = z.object({
  lead_id: uuid,
  branch_id: uuid.optional(),
  package_id: uuid,
  subject_ids: z.array(uuid).min(1).optional(),
  tutor_id: uuid,
  mode: z.enum(['home_visit', 'branch', 'online']),
  family_address_id: uuid.optional(),
  room_id: uuid.optional(),
  meeting_url: z.string().url().max(2000).optional(),
  start_date: date,
  start_time: time,
  end_time: time,
}).strict().refine((value) => timeInSeconds(value.end_time) > timeInSeconds(value.start_time), {
  path: ['end_time'], message: 'Waktu selesai harus sesudah waktu mulai.',
}).refine((value) => value.mode !== 'home_visit' || Boolean(value.family_address_id), {
  path: ['family_address_id'], message: 'Alamat keluarga wajib untuk mode home_visit.',
}).refine((value) => value.mode !== 'branch' || Boolean(value.room_id), {
  path: ['room_id'], message: 'Ruangan wajib untuk mode branch.',
}).refine((value) => value.mode !== 'online' || Boolean(value.meeting_url), {
  path: ['meeting_url'], message: 'Tautan pertemuan wajib untuk mode online.',
});

const evaluationParamsSchema = z.object({ id: uuid }).strict();
const evaluationSchema = z.object({
  initial_ability: z.number().int().min(1).max(5),
  main_needs: z.string().trim().max(5000).nullable().optional(),
  recommended_package_id: uuid.nullable().optional(),
  recommended_frequency: z.number().int().min(1).max(7).nullable().optional(),
  follow_up_status: z.enum(['negotiation', 'converted', 'lost']),
  lost_reason: z.string().trim().min(1).max(5000).optional(),
}).strict().refine((value) => value.follow_up_status !== 'lost' || Boolean(value.lost_reason), {
  path: ['lost_reason'], message: 'Alasan wajib diisi bila prospek dinyatakan lost.',
});

module.exports = { createTrialSchema, evaluationParamsSchema, evaluationSchema };
