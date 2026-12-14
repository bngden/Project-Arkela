'use strict';

const { z } = require('zod');
const query = z.object({
  branch_id: z.string().uuid().optional(),
  period: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
});
exports.revenue = exports.quota = { query };
const id = z.string().uuid();
exports.migrate = {
  body: z.object({ contract_id: id, student_id: id, import_id: id, balance: z.number().int().positive().max(32767) }).strict(),
};
