'use strict';

const { z } = require('zod');

const resolveQuery = z
  .object({
    slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{3,30}$/).optional(),
    host: z.string().trim().toLowerCase().max(253).optional(),
  })
  .refine((q) => q.slug || q.host, { message: 'slug atau host wajib diisi' });

module.exports = { resolveQuery };
