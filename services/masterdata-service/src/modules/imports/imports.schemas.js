'use strict';

const { z } = require('zod');
const { phoneSchema } = require('../../phone');

const MAX_ROWS = 5000; // PRD: maks. 5.000 baris per impor
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const IMPORT_TYPES = ['families']; // tipe lain (students/tutors/contracts) belum ada di PRD

const idParams = z.object({ id: z.string().uuid() });
const uploadFields = z.object({ type: z.enum(IMPORT_TYPES).default('families') });

/** Kolom templat Excel (judul kolom tidak peka huruf besar/kecil). Satu baris = satu siswa (keluarga digabung per telepon). */
const COLUMNS = ['nama_keluarga', 'telepon', 'email', 'nama_siswa', 'jenjang', 'kelas', 'sekolah', 'tanggal_lahir', 'jenis_kelamin', 'sisa_kuota'];
const REQUIRED_COLUMNS = ['nama_keluarga', 'telepon'];

const blank = (v) => (v === undefined || v === null || String(v).trim() === '' ? undefined : v);
const text = (max) => z.preprocess(blank, z.string().trim().max(max).optional());

const GENDER = { l: 'male', p: 'female', male: 'male', female: 'female', 'laki-laki': 'male', perempuan: 'female' };

const familyRow = z
  .object({
    nama_keluarga: z.preprocess(blank, z.string({ required_error: 'wajib diisi' }).trim().min(1).max(120)),
    telepon: z.preprocess(blank, phoneSchema),
    email: z.preprocess(blank, z.string().trim().toLowerCase().email().max(160).optional()),
    nama_siswa: text(120),
    jenjang: text(20),
    kelas: text(20),
    sekolah: text(120),
    tanggal_lahir: z.preprocess(
      blank,
      z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'format YYYY-MM-DD')
        .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(d) <= new Date(), 'tanggal lahir tidak valid').optional(),
    ),
    jenis_kelamin: z.preprocess(
      (v) => (blank(v) === undefined ? undefined : GENDER[String(v).trim().toLowerCase()] || String(v)),
      z.enum(['male', 'female'], { errorMap: () => ({ message: 'isi L / P' }) }).optional(),
    ),
    sisa_kuota: z.preprocess(blank, z.coerce.number().int('harus bilangan bulat').min(0).max(10000).optional()),
  })
  .superRefine((r, ctx) => {
    if (!r.nama_siswa) {
      for (const f of ['jenjang', 'kelas', 'sekolah', 'tanggal_lahir', 'jenis_kelamin', 'sisa_kuota']) {
        if (r[f] !== undefined) ctx.addIssue({ code: 'custom', path: [f], message: 'isi nama_siswa terlebih dahulu' });
      }
    }
  });

module.exports = { MAX_ROWS, MAX_FILE_BYTES, IMPORT_TYPES, COLUMNS, REQUIRED_COLUMNS, idParams, uploadFields, familyRow };
