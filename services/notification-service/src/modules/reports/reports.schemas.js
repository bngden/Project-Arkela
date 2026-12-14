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
