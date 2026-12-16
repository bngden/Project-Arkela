'use strict';

const { z } = require('zod');

/** Nomor WhatsApp disimpan sebagai digit berawalan kode negara: "0812..." -> "62812...". */
function normalizePhone(value) {
  const digits = String(value).replace(/\D/g, '');
  return digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
}

const phoneSchema = z
  .string()
  .trim()
  .min(8)
  .max(25)
  .transform(normalizePhone)
  .refine((d) => /^\d{8,20}$/.test(d), { message: 'Nomor tidak valid (gunakan format 62812...).' });

module.exports = { normalizePhone, phoneSchema };
