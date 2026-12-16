'use strict';

const { z } = require('zod');

const uuid = z.string().uuid();
const contractParamsSchema = z.object({ id: uuid });
const leadStatsQuerySchema = z.object({
  start_date: z.string().date(),
  end_date: z.string().date(),
  branch_id: uuid.optional(),
}).refine(({ start_date, end_date }) => start_date <= end_date, {
  path: ['end_date'],
  message: 'Tanggal akhir harus sama dengan atau setelah tanggal awal.',
});

module.exports = { contractParamsSchema, leadStatsQuerySchema };
