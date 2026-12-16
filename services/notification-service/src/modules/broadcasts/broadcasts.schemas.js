'use strict';

const { z } = require('zod');

exports.create = {
  body: z.object({
    template_code: z.string().min(1).max(10),
    category: z.enum(['utility', 'authentication', 'marketing']),
    segment: z.record(z.any()).default({}),
    scheduled_at: z.string().datetime({ offset: true }).nullable().optional(),
  }),
};
exports.report = { params: z.object({ id: z.string().uuid() }) };
