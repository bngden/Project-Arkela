'use strict';

const { z } = require('zod');

const query = z.object({ tutor_id: z.string().uuid() });
exports.earnings = { query };
exports.download = { params: z.object({ id: z.string().uuid() }) };
exports.payslips = {
  query: query.extend({ cursor: z.string().uuid().optional(), limit: z.coerce.number().int().min(1).max(100).default(20) }),
};
