'use strict';

const { z } = require('zod');

const uuid = z.string().uuid();
const idParams = z.object({ id: uuid });

const topicsQuery = z.object({
  subject_id: uuid.optional(),
  level_id: uuid.optional(),
  cursor: uuid.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(100), // bank bab: default penuh satu halaman
});

const packagesQuery = z.object({
  is_active: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  cursor: uuid.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const money = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);

/**
 * Upsert berdasarkan `code` (MDS-19). Semua field selain code opsional agar pembaruan parsial tidak menimpa
 * nilai lama dengan default; kelengkapan saat membuat paket baru dicek di service.
 */
const packageBody = z
  .object({
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,30}$/, 'kode 2-30 huruf/angka'),
    name: z.string().trim().min(1).max(120).optional(),
    class_type: z.enum(['private', 'semi_private', 'group']).optional(),
    max_students: z.number().int().min(1).max(100).optional(),
    mode: z.enum(['home_visit', 'branch', 'online']).nullable().optional(),
    billing_scheme: z.enum(['prepaid', 'monthly']).optional(),
    session_duration_min: z.number().int().min(1).max(600).optional(),
    quota_sessions: z.number().int().min(0).max(1000).optional(),
    price_per_session: money.optional(),
    tutor_fee_per_session: money.optional(),
    transport_fee: money.optional(),
    transport_billing: z.enum(['charge_parent', 'pay_tutor', 'both', 'none']).optional(),
    registration_fee: money.optional(),
    is_active: z.boolean().optional(),
    is_public: z.boolean().optional(),
    subject_ids: z.array(uuid).max(50).transform((a) => [...new Set(a)]).optional(),
  });

const holidayBody = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'format YYYY-MM-DD').refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), { message: 'tanggal tidak valid' }),
  name: z.string().trim().min(1).max(120),
  branch_id: uuid.nullable().optional(), // null/kosong = seluruh tenant
});

module.exports = { idParams, topicsQuery, packagesQuery, packageBody, holidayBody };
