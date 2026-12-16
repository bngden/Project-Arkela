'use strict';

const { z } = require('zod');

const uuid = z.string().uuid();
const isoDate = z.string().date();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/);

const sessionParamsSchema = z.object({ id: uuid });
const schedulePatternSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  start_time: time,
  end_time: time,
});
const referencePointSchema = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
const conflictCheckSchema = z.object({
  branch_id: uuid,
  room_id: uuid.nullable().optional(),
  tutor_id: uuid.nullable().optional(),
  student_ids: z.array(uuid).default([]),
  reference_point: referencePointSchema.nullable().optional(),
  schedule: z.array(schedulePatternSchema).min(1),
  start_date: isoDate,
  sessions_count: z.number().int().min(1).max(10000),
  duration_min: z.number().int().positive().max(1440),
  timezone: z.string().min(1).optional(),
  holidays: z.array(isoDate).default([]),
});
const sessionStatsQuerySchema = z.object({
  start_date: isoDate.optional(),
  end_date: isoDate.optional(),
  branch_id: uuid.optional(),
}).superRefine((query, ctx) => {
  if (Boolean(query.start_date) !== Boolean(query.end_date)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['end_date'], message: 'start_date dan end_date harus diisi bersama.' });
  }
  if (query.start_date && query.end_date && query.start_date > query.end_date) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['end_date'], message: 'end_date harus sama dengan atau setelah start_date.' });
  }
});

module.exports = { sessionParamsSchema, conflictCheckSchema, sessionStatsQuerySchema };
