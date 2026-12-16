'use strict';

const { z } = require('zod');
const params = z.object({ id: z.string().uuid() });
exports.list = { query: z.object({ cursor: z.string().uuid().optional(), limit: z.coerce.number().int().min(1).max(100).default(20) }) };
exports.detail = exports.close = exports.approve = exports.transfer = { params };
exports.adjust = {
  params,
  body: z
    .object({ type: z.enum(['bonus', 'deduction']), amount: z.number().int().positive().safe(), reason: z.string().trim().min(1).max(500) })
    .strict(),
};
