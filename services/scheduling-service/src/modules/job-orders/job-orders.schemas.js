'use strict';

const { z } = require('zod');

const uuid = z.string().uuid();
const jobOrderParamsSchema = z.object({ id: uuid });
const listQuerySchema = z.object({
  status: z.enum(['open', 'filled', 'expired', 'cancelled']).optional(),
  branch_id: uuid.optional(),
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

module.exports = { jobOrderParamsSchema, listQuerySchema };
