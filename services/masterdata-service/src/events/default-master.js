'use strict';

/**
 * Master global bawaan (jenjang & mapel) yang disalin ke tenant baru oleh handler tenant.created (MDS-30).
 * ASUMSI: tidak ada tabel master global di migrasi, jadi daftar ini yang menjadi sumbernya.
 * Konfirmasi isi final ke tim bisnis (lihat task/04-masterdata-service/CATATAN.md).
 */
const DEFAULT_LEVELS = [
  { code: 'TK', name: 'TK / PAUD', sort_order: 1 },
  { code: 'SD', name: 'SD', sort_order: 2 },
  { code: 'SMP', name: 'SMP', sort_order: 3 },
  { code: 'SMA', name: 'SMA / SMK', sort_order: 4 },
  { code: 'UMUM', name: 'Umum / Dewasa', sort_order: 5 },
];

const DEFAULT_SUBJECTS = [
  { code: 'MTK', name: 'Matematika' },
  { code: 'IPA', name: 'IPA' },
  { code: 'IPS', name: 'IPS' },
  { code: 'BIN', name: 'Bahasa Indonesia' },
  { code: 'BIG', name: 'Bahasa Inggris' },
  { code: 'FIS', name: 'Fisika' },
  { code: 'KIM', name: 'Kimia' },
  { code: 'BIO', name: 'Biologi' },
  { code: 'CALISTUNG', name: 'Calistung' },
];

module.exports = { DEFAULT_LEVELS, DEFAULT_SUBJECTS };
