'use strict';

const { z } = require('zod');
const query = z.object({
  branch_id: z.string().uuid().optional(),
  period: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
});
exports.summary = { query: query.required({ period: true }) };
exports.exportCreate = {
  body: z.object({
    report_type: z.enum(['operational', 'revenue', 'payroll', 'quota']).default('operational'),
    period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    branch_id: z.string().uuid().optional(),
    format: z.enum(['xlsx', 'pdf']),
  }),
};
exports.exportGet = { params: z.object({ id: z.string().uuid() }) };
