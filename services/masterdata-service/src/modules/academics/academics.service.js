'use strict';

const { EVENTS } = require('@arkela/contracts');
const { enqueueEvent, errors, uuidv7 } = require('@arkela/common');
const repo = require('./academics.repository');

const PACKAGE_DEFAULTS = Object.freeze({
  max_students: 1, mode: null, billing_scheme: 'prepaid', quota_sessions: 0, transport_fee: 0,
  transport_billing: 'none', registration_fee: 0, is_active: true, is_public: true,
});
const REQUIRED_ON_CREATE = ['name', 'class_type', 'session_duration_min', 'price_per_session', 'tutor_fee_per_session'];
const MONEY_FIELDS = ['price_per_session', 'tutor_fee_per_session', 'transport_fee', 'registration_fee'];

/** bigint dari pg berupa string; API & event memakai angka Rupiah (aman di bawah 2^53). */
function toApi(row) {
  const out = { ...row };
  for (const f of MONEY_FIELDS) if (out[f] !== undefined && out[f] !== null) out[f] = Number(out[f]);
  return out;
}

function invalid(path, message) {
  return errors.validation({ issues: [{ in: 'body', path, message }] });
}

function createAcademicsService({ db, internal }) {
  const withTenant = (tenantId, fn) => db.withTenant(tenantId, fn);

  const levels = (tenantId) => withTenant(tenantId, async (c) => ({ data: await repo.listLevels(c, tenantId) }));
  const subjects = (tenantId) => withTenant(tenantId, async (c) => ({ data: await repo.listSubjects(c, tenantId) }));

  /** Daftar bab; paginasi kursor naik berdasarkan id (uuidv7 = urutan pembuatan). */
  const topics = (tenantId, { subject_id: subjectId, level_id: levelId, cursor, limit }) => withTenant(tenantId, async (c) => {
    const rows = await repo.listTopics(c, { tenantId, subjectId, levelId, cursor, limit });
    const data = rows.slice(0, limit);
    return { data, next_cursor: rows.length > limit ? data[data.length - 1].id : null };
  });

  const listPackages = (tenantId, { is_active: isActive, cursor, limit }) => withTenant(tenantId, async (c) => {
    const rows = await repo.listPackages(c, { tenantId, isActive, cursor, limit });
    const data = rows.slice(0, limit).map(toApi);
    return { data, next_cursor: rows.length > limit ? data[data.length - 1].id : null };
  });

  const publicPackages = (tenantId) => withTenant(tenantId, async (c) => ({ data: (await repo.listPublicPackages(c, tenantId)).map(toApi) }));

  /** MDS-19 Upsert paket berdasarkan kode; mode online -> transport 0; terbitkan package.updated. */
  async function savePackage({ tenantId, requestId, body }) {
    return withTenant(tenantId, async (client) => {
      const existing = await repo.findPackageByCodeForUpdate(client, { tenantId, code: body.code });
      const { subject_ids: subjectIds, code, ...patch } = body;
      const values = { ...PACKAGE_DEFAULTS, ...(existing || {}) };
      for (const [k, v] of Object.entries(patch)) if (v !== undefined) values[k] = v;

      if (!existing) {
        const missing = REQUIRED_ON_CREATE.filter((f) => values[f] === undefined || values[f] === null);
        if (missing.length) throw errors.validation({ issues: missing.map((path) => ({ in: 'body', path, message: 'wajib diisi saat membuat paket baru' })) });
      }
      if (values.class_type === 'private' && Number(values.max_students) !== 1) throw invalid('max_students', 'kelas private harus 1 siswa');
      if (values.class_type !== 'private' && Number(values.max_students) < 2) throw invalid('max_students', 'kelas semi_private/group minimal 2 siswa');
      if (values.mode === 'online') { // online tidak ada transport
        values.transport_fee = 0;
        values.transport_billing = 'none';
      }
      if (subjectIds && subjectIds.length && (await repo.countSubjects(client, { tenantId, ids: subjectIds })) !== subjectIds.length) {
        throw invalid('subject_ids', 'Ada mapel yang tidak ditemukan.');
      }

      const id = existing ? existing.id : uuidv7();
      if (existing) await repo.updatePackage(client, { id, tenantId, values });
      else await repo.insertPackage(client, { id, tenantId, code, values });
      if (subjectIds) await repo.replacePackageSubjects(client, { tenantId, packageId: id, subjectIds });

      await enqueueEvent(client, { producer: 'masterdata', type: EVENTS.PACKAGE_UPDATED, tenantId, requestId, data: { package_id: id } });
      return { created: !existing, package: toApi(await repo.findPackage(client, { tenantId, id })) };
    });
  }

  /** MDS-21 Libur lembaga/cabang. Cabang divalidasi ke Tenant via klien internal (di luar transaksi). */
  async function addHoliday({ tenantId, requestId, body, scope }) {
    const branchId = body.branch_id || null;
    if (scope && (!branchId || !scope.includes(branchId))) {
      throw errors.forbidden(branchId ? 'Cabang di luar cakupan Anda.' : 'Libur seluruh lembaga hanya dapat dibuat Owner.');
    }
    if (branchId) {
      try {
        await internal.get('tenant', `/internal/branches/${branchId}`, { tenantId, requestId });
      } catch (err) {
        if (err.code === 'NOT_FOUND') throw invalid('branch_id', 'Cabang tidak ditemukan.');
        throw err;
      }
    }
    return withTenant(tenantId, async (client) => {
      if (await repo.holidayExists(client, { tenantId, branchId, date: body.date })) throw errors.conflict('Libur pada tanggal tersebut sudah ada.');
      return repo.insertHoliday(client, { id: uuidv7(), tenantId, branchId, date: body.date, name: body.name });
    });
  }

  // Admin melihat libur seluruh lembaga dan libur cabangnya.
  async function listHolidays({ tenantId, scope }) {
    return db.withTenant(tenantId, (client) => repo.listHolidays(client, { tenantId, branchIds: scope }));
  }

  return { levels, subjects, topics, listPackages, publicPackages, savePackage, addHoliday, listHolidays };
}

module.exports = { createAcademicsService, toApi, MONEY_FIELDS };
