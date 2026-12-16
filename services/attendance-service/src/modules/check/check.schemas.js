'use strict';

const { z } = require('zod');

/**
 * Skema validasi modul "check" — Attendance & Session Service.
 * Skema zod untuk body/query/params endpoint modul ini; dipakai validate() di routes.
 */
const uuid = z.string().uuid();
const locationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy_m: z.number().positive().max(10000),
  device_time: z.string().datetime({ offset: true }),
  reason: z.string().trim().min(3).max(500).optional(),
  samples: z.array(z.object({
    lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180),
    accuracy_m: z.number().positive().max(10000),
  })).length(3),
  device_info: z.record(z.any()).optional().default({}),
});
const checkInSchema = locationSchema.extend({
  selfie_base64: z.string().min(16).max(8 * 1024 * 1024),
  selfie_mime_type: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
});
const checkOutSchema = locationSchema;
const studentSchema = z.object({
  student_id: uuid,
  attendance: z.enum(['present', 'sick', 'permitted', 'absent']),
  understanding_score: z.number().int().min(1).max(5).nullable().optional(),
  exercise_score: z.number().min(0).max(100).nullable().optional(),
  note_for_parent: z.string().max(300).nullable().optional(),
});
const reportSchema = z.object({
  subject_id: uuid.nullable().optional(), topic_id: uuid.nullable().optional(),
  material_notes: z.string().max(5000).nullable().optional(),
  photo_keys: z.array(z.string().min(1).max(1024)).max(3).default([]),
  students: z.array(studentSchema).min(1).max(100),
}).superRefine((value, ctx) => {
  const ids = value.students.map((student) => student.student_id);
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['students'], message: 'Siswa tidak boleh duplikat.' });
});
const sessionParamsSchema = z.object({ id: uuid });

module.exports = { checkInSchema, checkOutSchema, reportSchema, sessionParamsSchema };
