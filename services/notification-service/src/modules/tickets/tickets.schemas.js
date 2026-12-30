'use strict';

const { z } = require('zod');

exports.create = {
  body: z.object({
    category: z.enum(['schedule', 'tutor', 'billing', 'academic', 'technical', 'other']),
    subject: z.string().trim().min(3).max(160),
  }),
};
exports.list = {
  query: z.object({
    cursor: z.string().uuid().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
};
exports.message = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({ body: z.string().trim().min(1).max(5000) }),
};
exports.update = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({ status: z.enum(['open', 'in_progress', 'waiting', 'resolved', 'closed']).optional(), assigned_to: z.string().uuid().nullable().optional() }),
};
exports.messages = { params: z.object({ id: z.string().uuid() }) };
