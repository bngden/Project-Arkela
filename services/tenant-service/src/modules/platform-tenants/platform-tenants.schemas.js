'use strict';

const { z } = require('zod');
const { statusesOf } = require('@arkela/contracts');

const RESERVED_SLUGS = ['admin', 'api', 'www', 'app', 'mail', 'help', 'status'];

const idParams = z.object({ id: z.string().uuid() });

const slug = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/, 'slug 3-30 karakter: huruf kecil, angka, tanda hubung')
  .refine((s) => !RESERVED_SLUGS.includes(s), { message: `slug cadangan: ${RESERVED_SLUGS.join(', ')}` });

const createTenantBody = z.object({
  name: z.string().trim().min(1).max(120),
  slug,
  owner_name: z.string().trim().min(1).max(120),
  owner_email: z.string().trim().toLowerCase().email().max(160),
  owner_phone: z.string().trim().regex(/^\d{8,20}$/, 'nomor harus berupa digit (format 62...)').optional(),
  city: z.string().trim().max(80).optional(),
  timezone: z.enum(['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura']).default('Asia/Jakarta'),
  plan_code: z.string().trim().min(1).max(30),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'format YYYY-MM-DD').refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), { message: 'tanggal tidak valid' }).optional(),
});

const listQuery = z.object({
  status: z.enum(statusesOf('tenant')).optional(),
  q: z.string().trim().min(1).max(80).optional(),
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const statusBody = z.object({
  status: z.enum(statusesOf('tenant')),
  reason: z.string().trim().min(1).max(500).optional(),
});

const money = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const limit = z.number().int().min(1).nullable(); // null = tidak terbatas

const planBody = z.object({
  code: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{2,30}$/, 'kode paket 2-30 karakter'),
  name: z.string().trim().min(1).max(80).optional(),
  price_monthly: money.nullable().optional(),
  price_yearly: money.nullable().optional(),
  max_branches: limit.optional(),
  max_active_tutors: limit.optional(),
  max_active_students: limit.optional(),
  wa_quota_monthly: limit.optional(),
  storage_mb: limit.optional(),
  modules: z.array(z.string().regex(/^[a-z0-9_]{2,60}$/)).max(30).optional(),
  is_available: z.boolean().optional(),
});

module.exports = { RESERVED_SLUGS, idParams, createTenantBody, listQuery, statusBody, planBody };
