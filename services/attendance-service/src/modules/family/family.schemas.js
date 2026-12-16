'use strict';

const { z } = require('zod');

/**
 * Skema validasi modul "family" — Attendance & Session Service.
 * Skema zod untuk body/query/params endpoint modul ini; dipakai validate() di routes.
 */
const reportsQuerySchema = z.object({
  cursor: z.string().min(1).max(512).regex(/^[A-Za-z0-9_-]+$/).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
}).superRefine((value, ctx) => {
  if (value.from && value.to && value.from > value.to) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['to'], message: 'Tanggal akhir harus sama atau setelah tanggal awal.' });
  }
});

module.exports = { reportsQuerySchema };
