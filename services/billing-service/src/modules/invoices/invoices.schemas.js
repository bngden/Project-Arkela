'use strict';

const { z } = require('zod');
const params = z.object({ id: z.string().uuid() });
exports.list = { query: z.object({ cursor: z.string().uuid().optional(), limit: z.coerce.number().int().min(1).max(100).default(20) }) };
const id = z.string().uuid();
exports.list.query = exports.list.query.extend({ family_id: id.optional() });
exports.detail = { params };
exports.create = {
  body: z
    .object({
      branch_id: id,
      family_id: id,
      contract_id: id.optional(),
      due_date: z.string().date(),
      quota_sessions: z.number().int().min(0).max(32767).default(0),
    })
    .strict(),
};
exports.item = {
  params,
  body: z
    .object({
      description: z.string().trim().min(1).max(200),
      type: z.enum(['package', 'registration', 'transport', 'module', 'penalty', 'discount', 'other']),
      quantity: z.number().int().positive().max(10000).default(1),
      unit_price: z.number().int().positive().safe(),
    })
    .strict(),
};
exports.issue = {
  params,
  body: z.object({
    branch_code: z
      .string()
      .regex(/^[A-Z0-9_-]{1,10}$/)
      .optional(),
  }),
};
exports.cancel = { params, body: z.object({ reason: z.string().trim().min(1).max(500) }) };
