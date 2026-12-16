'use strict';

const { z } = require('zod');

/**
 * Kunci kebijakan operasional yang diizinkan beserta default dan rentangnya.
 * ASUMSI: rentang selain radius geofence (50-1.000 m, PRD) diturunkan dari kebutuhan PRD
 * karena SRS FR-OWN-07 tidak ada di repo — konfirmasi ke tim bisnis (lihat CATATAN.md).
 */
const POLICY = Object.freeze({
  geofence_radius_m: { schema: z.number().int().min(50).max(1000), default: 100 }, // radius geofence check-in (m)
  quota_critical_threshold: { schema: z.number().int().min(1).max(10), default: 2 }, // sisa sesi yang dianggap kritis
  evaluation_deadline_hours: { schema: z.number().int().min(1).max(168), default: 24 }, // batas pengisian evaluasi
  books_close_day: { schema: z.number().int().min(1).max(28), default: 25 }, // tanggal tutup buku bulanan
});

const POLICY_KEYS = Object.keys(POLICY);
const POLICY_DEFAULTS = Object.freeze(Object.fromEntries(POLICY_KEYS.map((k) => [k, POLICY[k].default])));

const getQuery = z.object({ branch_id: z.string().uuid().optional() });

const updateBody = z
  .object({
    branch_id: z.string().uuid().nullable().optional(), // null/kosong = seluruh tenant
    settings: z.record(z.unknown()),
  })
  .superRefine((body, ctx) => {
    const keys = Object.keys(body.settings);
    if (!keys.length) ctx.addIssue({ code: 'custom', path: ['settings'], message: 'minimal satu kunci kebijakan' });
    for (const key of keys) {
      if (!POLICY[key]) {
        ctx.addIssue({ code: 'custom', path: ['settings', key], message: `kunci tidak dikenal; yang diizinkan: ${POLICY_KEYS.join(', ')}` });
        continue;
      }
      const r = POLICY[key].schema.safeParse(body.settings[key]);
      if (!r.success) ctx.addIssue({ code: 'custom', path: ['settings', key], message: r.error.issues[0].message });
    }
  });

module.exports = { POLICY, POLICY_KEYS, POLICY_DEFAULTS, getQuery, updateBody };
