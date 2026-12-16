'use strict';

const { z } = require('zod');

/**
 * Skema validasi modul "schedules" — Scheduling Service.
 * Skema zod untuk body/query/params endpoint modul ini; dipakai validate() di routes.
 */
const uuid = z.string().uuid();
const date = z.string().date();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/);
const timeSeconds = (value) => {
  const [hour, minute, second = 0] = value.split(':').map(Number);
  return hour * 3600 + minute * 60 + second;
};
const pattern = z.object({
  weekday: z.number().int().min(0).max(6),
  start_time: time,
  end_time: time,
}).strict().refine((value) => timeSeconds(value.end_time) > timeSeconds(value.start_time), {
  path: ['end_time'], message: 'Waktu selesai harus setelah waktu mulai.',
});

const contractParamsSchema = z.object({ id: uuid });
const confirmScheduleBodySchema = z.object({
  schedule: z.array(pattern).min(1).max(7).optional(),
  start_date: date.optional(),
  timezone: z.string().min(1).max(100).optional(),
  holidays: z.array(date).max(366).default([]),
}).strict().default({});

module.exports = { contractParamsSchema, confirmScheduleBodySchema };
