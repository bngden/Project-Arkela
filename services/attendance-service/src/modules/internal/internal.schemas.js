'use strict';

const { z } = require('zod');

/**
 * Skema validasi modul "internal" — Attendance & Session Service.
 * Skema zod untuk body/query/params endpoint modul ini; dipakai validate() di routes.
 */
const statsQuerySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  branch_id: z.string().uuid().optional(),
}).superRefine((value, ctx) => {
  if (value.from && value.to && value.from > value.to) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['to'], message: 'Tanggal akhir harus sama atau setelah tanggal awal.' });
  }
});

module.exports = { statsQuerySchema };
