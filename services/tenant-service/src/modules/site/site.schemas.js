'use strict';

const { z } = require('zod');

const section = z.object({
  type: z.string().trim().min(1).max(40),
  title: z.string().trim().max(160).optional(),
  body: z.string().trim().max(5000).optional(),
  items: z.array(z.record(z.unknown())).max(50).optional(),
});

// Semua field opsional (patch parsial); null mengosongkan nilai.
const updateBody = z
  .object({
    tagline: z.string().trim().max(160).nullable().optional(),
    about: z.string().trim().max(10000).nullable().optional(),
    contact_phone: z.string().trim().regex(/^\d{8,20}$/, 'nomor harus berupa digit (format 62...)').nullable().optional(),
    contact_email: z.string().trim().toLowerCase().email().max(160).nullable().optional(),
    hero_image_key: z.string().trim().max(500).nullable().optional(),
    sections: z.array(section).max(30).optional(),
  })
  .refine((b) => Object.keys(b).length > 0, { message: 'minimal satu field yang diubah' });

module.exports = { updateBody };
