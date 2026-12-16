'use strict';

const { EVENTS } = require('@arkela/contracts');
const { enqueueEvent, errors, uuidv7 } = require('@arkela/common');
const repo = require('./imports.repository');
const familiesRepo = require('../families/families.repository');
const { parseWorkbook } = require('./imports.parser');
const { familyRow } = require('./imports.schemas');
const { fetchPlanLimits, assertWithinLimit, lockTenantScope } = require('../../plan-limits');

const BATCH_FAMILIES = 100; // satu transaksi per batch; galat satu keluarga tidak menggagalkan batch (SAVEPOINT)
const QUOTA_CHUNK = 500;
const MAX_STORED_ERRORS = 1000;

const objectKeyFor = (tenantId, id) => `imports/${tenantId}/${id}.xlsx`;

function presentJob(job, extra = {}) {
  const { object_key: _objectKey, ...rest } = job; // kunci objek penyimpanan tidak perlu keluar dari service
  return { ...rest, ...extra };
}

function createImportsService({ db, internal, storage, logger }) {
  /**
   * Membaca + memvalidasi berkas: galat per baris (zod, jenjang tidak dikenal, nomor sudah terdaftar) dan
   * mengelompokkan baris valid per nomor telepon (satu keluarga, banyak siswa). Dipakai pratinjau DAN konfirmasi
   * sehingga keduanya selalu sepakat.
   */
  async function analyze(buffer, tenantId) {
    const rows = await parseWorkbook(buffer);
    const problems = [];
    const valid = [];
    for (const { row, data } of rows) {
      const parsed = familyRow.safeParse(data);
      if (parsed.success) valid.push({ row, ...parsed.data });
      else for (const issue of parsed.error.issues) problems.push({ row, field: issue.path[0] || null, message: issue.message });
    }

    const { levels, taken } = await db.withTenant(tenantId, async (client) => ({
      levels: await repo.levelsByKey(client, { tenantId }),
      taken: await repo.existingPhones(client, { tenantId, phones: [...new Set(valid.map((r) => r.telepon))] }),
    }));

    const families = new Map();
    let validRows = 0;
    for (const r of valid) {
      if (taken.has(r.telepon)) {
        problems.push({ row: r.row, field: 'telepon', message: 'Nomor sudah terdaftar pada keluarga lain.' });
        continue;
      }
      let levelId = null;
      if (r.jenjang) {
        levelId = levels.get(r.jenjang.toLowerCase()) || null;
        if (!levelId) {
          problems.push({ row: r.row, field: 'jenjang', message: `Jenjang "${r.jenjang}" tidak ditemukan.` });
          continue;
        }
      }
      if (!families.has(r.telepon)) families.set(r.telepon, { phone: r.telepon, name: r.nama_keluarga, email: r.email, rows: [], students: [] });
      const fam = families.get(r.telepon);
      fam.rows.push(r.row);
      if (r.nama_siswa) {
        fam.students.push({
          row: r.row, fullName: r.nama_siswa, gender: r.jenis_kelamin, birthDate: r.tanggal_lahir, school: r.sekolah, levelId, grade: r.kelas, quota: r.sisa_kuota || 0,
        });
      }
      validRows += 1;
    }
    problems.sort((a, b) => a.row - b.row);
    return { total: rows.length, validRows, problems, families };
  }

  /** MDS-22 Unggah XLSX: validasi per baris, simpan berkas, buat import_jobs berstatus preview. */
  async function upload({ tenantId, userId, type, buffer }) {
    const result = await analyze(buffer, tenantId);
    const id = uuidv7();
    const objectKey = objectKeyFor(tenantId, id);
    await storage.put(objectKey, buffer);
    const stored = result.problems.slice(0, MAX_STORED_ERRORS);
    await db.withTenant(tenantId, (client) => repo.insertJob(client, {
      id, tenantId, type, objectKey, totalRows: result.total, failedRows: result.problems.length ? new Set(result.problems.map((p) => p.row)).size : 0, errors: stored, createdBy: userId,
    }));
    return {
      id,
      type,
      status: 'preview',
      total_rows: result.total,
      valid_rows: result.validRows,
      failed_rows: new Set(result.problems.map((p) => p.row)).size,
      families_to_create: result.families.size,
      students_to_create: [...result.families.values()].reduce((n, f) => n + f.students.length, 0),
      errors: stored,
      errors_truncated: result.problems.length > stored.length,
    };
  }

  /** Meneruskan sisa kuota ke Billing (reason migration) per potongan; kegagalan dicatat, tidak menggagalkan impor. */
  async function forwardQuota({ tenantId, importId, requestId, items }) {
    const failures = [];
    for (let i = 0; i < items.length; i += QUOTA_CHUNK) {
      const chunk = items.slice(i, i + QUOTA_CHUNK);
      try {
        await internal.post('billing', '/internal/quota/migrations', { import_id: importId, items: chunk }, {
          tenantId, requestId, idempotencyKey: `import:${importId}:${i / QUOTA_CHUNK}`,
        });
      } catch (err) {
        logger.warn({ err: err.message, importId }, 'sisa kuota hasil impor gagal diteruskan ke Billing');
        failures.push({ row: null, field: 'sisa_kuota', message: `Sisa kuota ${chunk.length} siswa belum diteruskan ke Billing: ${err.message}`, quota_items: chunk });
      }
    }
    return failures;
  }

  /** Eksekusi latar: batch per keluarga, SAVEPOINT per keluarga, progres tersimpan di tiap batch. */
  async function run({ tenantId, job, requestId }) {
    const id = job.id;
    let success = 0;
    let failedFamilies = 0;
    const problems = [];
    const quotaItems = [];
    try {
      await db.withTenant(tenantId, (client) => repo.markRunning(client, { tenantId, id }));
      const buffer = await storage.get(job.object_key);
      const analysis = await analyze(buffer, tenantId);
      problems.push(...analysis.problems);
      const failedRows = new Set(analysis.problems.map((p) => p.row));
      const limits = await fetchPlanLimits(internal, { tenantId, requestId });
      const families = [...analysis.families.values()];

      for (let i = 0; i < families.length; i += BATCH_FAMILIES) {
        const batch = families.slice(i, i + BATCH_FAMILIES);
        const batchQuota = [];
        const batchResult = await db.withTenant(tenantId, async (client) => {
          await lockTenantScope(client, 'students', tenantId);
          let used = await familiesRepo.countActiveStudents(client, tenantId);
          let ok = 0;
          const bad = [];
          for (const fam of batch) {
            await repo.savepoint(client);
            try {
              assertWithinLimit({ limit: limits.max_active_students, used, adding: fam.students.length, name: 'max_active_students' });
              const familyId = uuidv7();
              await repo.insertImportedFamily(client, { id: familyId, tenantId, name: fam.name, primaryPhone: fam.phone, email: fam.email });
              const created = [];
              for (const s of fam.students) {
                const studentId = uuidv7();
                await familiesRepo.insertStudent(client, {
                  id: studentId, tenantId, familyId, fullName: s.fullName, gender: s.gender, birthDate: s.birthDate, school: s.school, levelId: s.levelId, grade: s.grade,
                });
                await enqueueEvent(client, { producer: 'masterdata', type: EVENTS.STUDENT_CREATED, tenantId, requestId, data: { student_id: studentId, family_id: familyId } });
                if (s.quota > 0) created.push({ student_id: studentId, family_id: familyId, remaining_sessions: s.quota });
              }
              await repo.releaseSavepoint(client);
              used += fam.students.length;
              ok += fam.rows.length;
              batchQuota.push(...created);
            } catch (err) {
              await repo.rollbackToSavepoint(client);
              const message = err.code === '23505' ? 'Nomor sudah terdaftar pada keluarga lain.' : err.message;
              for (const row of fam.rows) bad.push({ row, field: null, message });
            }
          }
          return { ok, bad };
        });
        success += batchResult.ok;
        problems.push(...batchResult.bad);
        for (const b of batchResult.bad) failedRows.add(b.row);
        failedFamilies += batchResult.bad.length;
        quotaItems.push(...batchQuota);
        await db.withTenant(tenantId, (client) => repo.saveProgress(client, {
          tenantId, id, successRows: success, failedRows: failedRows.size, errors: problems.slice(0, MAX_STORED_ERRORS),
        }));
      }

      // Hanya keluarga yang benar-benar tersimpan yang kuotanya diteruskan (batchQuota hanya diisi setelah savepoint dilepas).
      const quotaFailures = quotaItems.length ? await forwardQuota({ tenantId, importId: id, requestId, items: quotaItems }) : [];
      problems.push(...quotaFailures);
      const finalFailed = new Set(problems.filter((p) => p.row !== null).map((p) => p.row)).size;
      await db.withTenant(tenantId, (client) => repo.finishJob(client, {
        tenantId, id, status: 'done', successRows: success, failedRows: finalFailed, errors: problems.slice(0, MAX_STORED_ERRORS),
      }));
      return { success, failed: finalFailed, failedFamilies };
    } catch (err) {
      logger.error({ err, importId: id }, 'impor gagal');
      await db.withTenant(tenantId, (client) => repo.finishJob(client, {
        tenantId, id, status: 'failed', successRows: success, failedRows: new Set(problems.filter((p) => p.row !== null).map((p) => p.row)).size,
        errors: [...problems, { row: null, field: null, message: `Impor berhenti: ${err.message}` }].slice(0, MAX_STORED_ERRORS),
      })).catch((e) => logger.error({ err: e, importId: id }, 'status impor gagal tidak tersimpan'));
      return null;
    }
  }

  /**
   * MDS-23 Konfirmasi: status preview -> queued secara atomik (konfirmasi ganda -> 409), lalu dijalankan di latar.
   * `completion` hanya untuk pengujian; HTTP langsung membalas 202.
   */
  async function confirm({ tenantId, id, requestId }) {
    const job = await db.withTenant(tenantId, async (client) => {
      const claimed = await repo.claimForConfirm(client, { tenantId, id });
      if (claimed) return claimed;
      const existing = await repo.findJob(client, { tenantId, id });
      if (!existing) throw errors.notFound('Impor');
      throw errors.conflict(`Impor berstatus "${existing.status}" dan tidak dapat dikonfirmasi.`);
    });
    const completion = new Promise((resolve) => setImmediate(() => resolve(run({ tenantId, job, requestId }))));
    return { job: presentJob(job), completion };
  }

  return { upload, confirm, analyze, run };
}

module.exports = { createImportsService };
