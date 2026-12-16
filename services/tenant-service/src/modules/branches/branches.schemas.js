'use strict';

const { z } = require('zod');

const idParams = z.object({ id: z.string().uuid() });

// Jam operasional: { "1": ["08:00","21:00"], ... } dengan 0 = Minggu.
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'format HH:MM');
const openingHours = z
  .record(z.string().regex(/^[0-6]$/, 'kunci hari 0-6'), z.tuple([hhmm, hhmm]))
  .refine((h) => Object.values(h).every(([open, close]) => open < close), { message: 'jam buka harus sebelum jam tutup' });

const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,10}$/, 'kode 2-10 huruf/angka');
const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);

const listQuery = z.object({
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const createBody = z.object({
  code,
  name: z.string().trim().min(1).max(120),
  address: z.string().trim().max(500).optional(),
  latitude: latitude.optional(),
  longitude: longitude.optional(),
  opening_hours: openingHours.optional(),
});

// Koordinat: dua-duanya terisi atau dua-duanya null (satu titik utuh).
const updateBody = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    address: z.string().trim().max(500).nullable().optional(),
    latitude: latitude.nullable().optional(),
    longitude: longitude.nullable().optional(),
    opening_hours: openingHours.optional(),
    is_active: z.boolean().optional(),
  })
  .refine((b) => Object.keys(b).length > 0, { message: 'minimal satu field yang diubah' })
  .refine((b) => (b.latitude === undefined) === (b.longitude === undefined), { message: 'latitude dan longitude harus diisi bersamaan' })
  .refine((b) => (b.latitude === null) === (b.longitude === null) || b.latitude === undefined, { message: 'latitude dan longitude harus sama-sama null atau terisi' });

const roomBody = z.object({
  name: z.string().trim().min(1).max(60),
  capacity: z.number().int().min(1).max(500).default(1),
});

module.exports = { idParams, listQuery, createBody, updateBody, roomBody };
