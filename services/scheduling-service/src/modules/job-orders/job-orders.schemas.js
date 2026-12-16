'use strict';

const { z } = require('zod');

const uuid = z.string().uuid();
const jobOrderParamsSchema = z.object({ id: uuid });
const withdrawParamsSchema = z.object({ id: uuid, applicationId: uuid });
const codeParamsSchema = z.object({ code: z.string().trim().regex(/^[A-Za-z0-9]{1,4}-[A-Za-z0-9]{1,7}$/).max(12) });
const applyBodySchema = z.object({
  note: z.string().trim().max(2000).optional(),
  proposed_time: z.string().trim().max(2000).optional(),
}).strict().default({});
const assignBodySchema = z.object({ tutor_id: uuid }).strict();
const listQuerySchema = z.object({
  status: z.enum(['open', 'filled', 'expired', 'cancelled']).optional(),
  branch_id: uuid.optional(),
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

module.exports = {
  jobOrderParamsSchema, withdrawParamsSchema, codeParamsSchema,
  applyBodySchema, assignBodySchema, listQuerySchema,
};
