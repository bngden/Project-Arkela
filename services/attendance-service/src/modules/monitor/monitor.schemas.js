'use strict';

const { z } = require('zod');

/**
 * Skema validasi modul "monitor" — Attendance & Session Service.
 * Skema zod untuk body/query/params endpoint modul ini; dipakai validate() di routes.
 */
const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const cursor = z.string().min(1).max(512).regex(/^[A-Za-z0-9_-]+$/).optional();
const pagination = {
  cursor,
  limit: z.coerce.number().int().min(1).max(100).default(20),
};
const monitorQuerySchema = z.object({
  ...pagination,
  date: date.optional(), branch_id: uuid.optional(),
});
const sessionParamsSchema = z.object({ sessionId: uuid });
const reviewSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  note: z.string().trim().max(2000).optional(),
}).superRefine((value, ctx) => {
  if (value.decision === 'rejected' && !value.note) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['note'], message: 'Alasan wajib diisi saat menolak presensi.' });
  }
});
const reportsQuerySchema = z.object({
  ...pagination,
  from: date.optional(), to: date.optional(), branch_id: uuid.optional(),
  score_below: z.coerce.number().int().min(2).max(5).optional().default(3),
}).superRefine((value, ctx) => {
  if (value.from && value.to && value.from > value.to) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['to'], message: 'Tanggal akhir harus sama atau setelah tanggal awal.' });
  }
});

module.exports = { monitorQuerySchema, sessionParamsSchema, reviewSchema, reportsQuerySchema };
