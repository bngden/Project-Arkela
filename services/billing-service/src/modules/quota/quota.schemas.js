'use strict';

const { z } = require('zod');

const id = z.string().uuid();
const key = z.object({ contract_id: id, student_id: id });
exports.balance = { query: key };
exports.adjust = {
  body: key
    .extend({
      delta: z
        .number()
        .int()
        .min(-32767)
        .max(32767)
        .refine((n) => n !== 0),
      reason: z.string().trim().min(1).max(500),
    })
    .strict(),
};
