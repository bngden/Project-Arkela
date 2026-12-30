'use strict';

const { z } = require('zod');

/**
 * Skema validasi modul "sessions" — Scheduling Service.
 * Skema zod untuk body/query/params endpoint modul ini; dipakai validate() di routes.
 */
const uuid = z.string().uuid();
const date = z.string().date();
const datetime = z.string().datetime({ offset: true });
const sessionStatus = z.enum(['scheduled', 'on_hold', 'ongoing', 'done', 'reported', 'disputed', 'rescheduled', 'cancelled', 'no_show']);
const rescheduleType = z.enum(['reschedule', 'leave', 'substitute']);
const timezone = z.string().min(1).max(100).refine((value) => {
  try { new Intl.DateTimeFormat('en-US', { timeZone: value }); return true; } catch { return false; }
}, 'Zona waktu tidak dikenal.');

const sessionParamsSchema = z.object({ id: uuid });
const requestParamsSchema = z.object({ id: uuid });
const sessionsQuerySchema = z.object({
  date: date.optional(),
  from: datetime.optional(),
  to: datetime.optional(),
  branch_id: uuid.optional(),
  tutor_id: uuid.optional(),
  status: sessionStatus.optional(),
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  timezone: timezone.default('Asia/Jakarta'),
}).superRefine((query, ctx) => {
  if (query.date && (query.from || query.to)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['date'], message: 'date tidak dapat digabung dengan from/to.' });
  }
  if (Boolean(query.from) !== Boolean(query.to)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['to'], message: 'from dan to harus diisi bersama.' });
  }
  if (query.from && query.to && Date.parse(query.from) >= Date.parse(query.to)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['to'], message: 'to harus setelah from.' });
  }
});

const rescheduleBodySchema = z.object({
  proposed_starts_at: datetime,
  reason: z.string().trim().min(1).max(2000),
}).strict();
const substituteBodySchema = z.object({ tutor_id: uuid, reason: z.string().trim().min(1).max(2000).optional() }).strict();
const cancelBodySchema = z.object({ reason: z.string().trim().min(1).max(2000) }).strict();
const createRequestBodySchema = z.object({
  session_id: uuid,
  type: rescheduleType,
  proposed_starts_at: datetime.optional(),
  reason: z.string().trim().min(1).max(2000),
}).strict().superRefine((body, ctx) => {
  if (body.type === 'reschedule' && !body.proposed_starts_at) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['proposed_starts_at'], message: 'Waktu baru wajib untuk permintaan reschedule.' });
  }
  if (body.type !== 'reschedule' && body.proposed_starts_at) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['proposed_starts_at'], message: 'Waktu baru hanya berlaku untuk permintaan reschedule.' });
  }
});
const decideRequestBodySchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  reason: z.string().trim().max(2000).optional(),
  substitute_tutor_id: uuid.optional(),
}).strict();

const requestsQuerySchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected']).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

module.exports = {
  requestsQuerySchema,
  sessionParamsSchema, requestParamsSchema, sessionsQuerySchema, rescheduleBodySchema,
  substituteBodySchema, cancelBodySchema, createRequestBodySchema, decideRequestBodySchema,
};
