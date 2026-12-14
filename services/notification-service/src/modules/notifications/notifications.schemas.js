'use strict';

const { z } = require('zod');
const params = z.object({ id: z.string().uuid() });
exports.list = { query: z.object({ cursor: z.string().uuid().optional(), limit: z.coerce.number().int().min(1).max(100).default(20) }) };
exports.read = { params };
