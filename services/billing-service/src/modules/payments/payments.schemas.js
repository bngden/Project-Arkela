'use strict';

const { z } = require('zod');

const params = z.object({ id: z.string().uuid() });
exports.manual = {
  params,
  body: z
    .object({
      amount: z.number().int().positive().safe(),
      paid_at: z.string().datetime(),
      bank_name: z.string().max(60).optional(),
      proof_key: z.string().max(500).optional(),
    })
    .strict(),
};
exports.intent = { params };
exports.pay = { params: z.object({ token: z.string().regex(/^[\w-]{43}$/) }) };
exports.webhook = {
  body: z.object({
    order_id: z.string().min(1).max(64),
    status_code: z.string(),
    gross_amount: z.string(),
    signature_key: z.string().optional(),
  }),
};
