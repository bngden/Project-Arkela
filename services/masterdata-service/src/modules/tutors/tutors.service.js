'use strict';

const { EVENTS, ROLES, assertTransition } = require('@arkela/contracts');
const { enqueueEvent, errors, uuidv7 } = require('@arkela/common');
const repo = require('./tutors.repository');
const { encryptField, maskField } = require('../../crypto');
const { fetchPlanLimits, assertWithinLimit, lockTenantScope } = require('../../plan-limits');

const UNIQUE_VIOLATION = '23505';

function invalid(path, message) {
  return errors.validation({ issues: [{ in: 'body', path, message }] });
}

/** Respons tidak pernah memuat NIK/rekening penuh (hanya 4 digit terakhir). */
function present(row) {
  const { bank_account_enc: bank, nik_enc: nik, domicile_lat: lat, domicile_lng: lng, ...rest } = row;
  const out = { ...rest };
  if (bank !== undefined) out.bank_account_masked = maskField(bank);
  if (nik !== undefined) out.nik_masked = maskField(nik);
  if (lat !== undefined) out.domicile_point = lat === null || lat === null ? null : { latitude: Number(lat), longitude: Number(lng) };
  return out;
}

function createTutorsService({ db, internal }) {
  /** MDS-01 */
  async function list(tenantId, q) {
    return db.withTenant(tenantId, async (client) => {
      const rows = await repo.listTutors(client, {
        tenantId, status: q.status, subjectId: q.subject_id, levelId: q.level_id, district: q.district, q: q.q, cursor: q.cursor, limit: q.limit,
      });
      const data = rows.slice(0, q.limit);
      return { data, next_cursor: rows.length > q.limit ? data[data.length - 1].id : null };
    });
  }

  async function detail(client, row, tenantId) {
    const [competencies, availabilities, unavailable, documents] = await Promise.all([
      repo.listCompetencies(client, { tenantId, tutorId: row.id }),
      repo.listAvailabilities(client, { tenantId, tutorId: row.id }),
      repo.listUnavailableDates(client, { tenantId, tutorId: row.id }),
      repo.listDocuments(client, { tenantId, tutorId: row.id }),
    ]);
    return { ...present(row), competencies, availabilities, unavailable_dates: unavailable, documents };
  }

  /** MDS-03 */
  async function get(tenantId, id) {
    return db.withTenant(tenantId, async (client) => {
      const row = await repo.findTutor(client, { tenantId, id });
      if (!row) throw errors.notFound('Tentor');
      return detail(client, row, tenantId);
    });
  }

  /** MDS-07 Profil diri tentor yang sedang login (dicari lewat user_id token, bukan input klien). */
  async function myProfile({ tenantId, userId }) {
    return db.withTenant(tenantId, async (client) => {
      const row = await repo.findTutorByUserId(client, { tenantId, userId });
      if (!row) throw errors.notFound('Profil tentor');
      return detail(client, row, tenantId);
    });
  }

  /**
   * MDS-02 Tambah tentor (status pending). Akun login dibuat lewat Identity (/internal/users, idempoten);
   * Identity dipanggil SETELAH cek nomor lokal agar tidak membuat akun yatim bila nomor sudah dipakai.
   */
  async function create({ tenantId, requestId, body }) {
    await db.withTenant(tenantId, async (client) => {
      if (await repo.phoneTaken(client, { tenantId, phone: body.phone })) throw errors.conflict('Nomor sudah terdaftar sebagai tentor.');
      if (body.tier_id && !(await repo.tierExists(client, { tenantId, id: body.tier_id }))) throw invalid('tier_id', 'Tingkatan tidak ditemukan.');
    });

    const account = await internal.post(
      'identity',
      '/internal/users',
      { full_name: body.full_name, phone: body.phone, role: ROLES.TUTOR, ...(body.email ? { email: body.email } : {}) },
      { tenantId, requestId, idempotencyKey: `tutor-${tenantId}-${body.phone}` },
    );

    const id = uuidv7();
    try {
      await db.withTenant(tenantId, (client) => repo.insertTutor(client, {
        id,
        tenantId,
        userId: account.user_id,
        fullName: body.full_name,
        gender: body.gender,
        phone: body.phone,
        email: body.email,
        tierId: body.tier_id,
        domicileAddress: body.domicile_address,
        serviceDistricts: body.service_districts,
        bankName: body.bank_name,
        bankAccountEnc: encryptField(body.bank_account),
        nikEnc: encryptField(body.nik),
      }));
    } catch (err) {
      if (err.code === UNIQUE_VIOLATION) throw errors.conflict('Nomor atau akun sudah terdaftar sebagai tentor.');
      throw err;
    }
    return get(tenantId, id);
  }

  /** MDS-04 */
  async function update({ tenantId, id, body }) {
    return db.withTenant(tenantId, async (client) => {
      const current = await repo.findTutorForUpdate(client, { tenantId, id });
      if (!current) throw errors.notFound('Tentor');
      if (body.tier_id && !(await repo.tierExists(client, { tenantId, id: body.tier_id }))) throw invalid('tier_id', 'Tingkatan tidak ditemukan.');
      const { bank_account: bank, nik, ...plain } = body;
      const patch = { ...plain };
      if (bank !== undefined) patch.bank_account_enc = encryptField(bank);
      if (nik !== undefined) patch.nik_enc = encryptField(nik);
      await repo.updateTutor(client, { tenantId, id, patch });
      return detail(client, await repo.findTutor(client, { tenantId, id }), tenantId);
    });
  }

  /**
   * MDS-05 Ubah status. Mesin status 'tutor'; menjadi approved (dari pending/suspended) menambah tentor aktif
   * sehingga dicek terhadap max_active_tutors paket (TNT-20) di bawah kunci per tenant.
   */
  async function changeStatus({ tenantId, requestId, id, status }) {
    // Batas paket diambil dulu (panggilan jaringan tidak boleh berada di dalam transaksi yang memegang kunci).
    const limits = status === 'approved' ? await fetchPlanLimits(internal, { tenantId, requestId }) : null;
    return db.withTenant(tenantId, async (client) => {
      const current = await repo.findTutorForUpdate(client, { tenantId, id });
      if (!current) throw errors.notFound('Tentor');
      assertTransition('tutor', current.status, status);
      if (status === 'approved') {
        await lockTenantScope(client, 'tutors', tenantId);
        const used = await repo.countByStatus(client, { tenantId, status: 'approved' });
        assertWithinLimit({ limit: limits.max_active_tutors, used, name: 'max_active_tutors' });
      }
      await repo.setStatus(client, { tenantId, id, status });
      await enqueueEvent(client, {
        producer: 'masterdata',
        type: EVENTS.TUTOR_STATUS_CHANGED,
        tenantId,
        requestId,
        data: { tutor_id: id, user_id: current.user_id || null, from: current.status, to: status },
      });
      return { id, status, previous_status: current.status };
    });
  }

  /** MDS-06 Ganti seluruh kompetensi mapel-jenjang. */
  async function setCompetencies({ tenantId, id, competencies }) {
    return db.withTenant(tenantId, async (client) => {
      const current = await repo.findTutorForUpdate(client, { tenantId, id });
      if (!current) throw errors.notFound('Tentor');
      const subjectIds = [...new Set(competencies.map((c) => c.subject_id))];
      const levelIds = [...new Set(competencies.map((c) => c.level_id))];
      if (subjectIds.length && (await repo.countSubjects(client, { tenantId, ids: subjectIds })) !== subjectIds.length) throw invalid('competencies', 'Ada mapel yang tidak ditemukan.');
      if (levelIds.length && (await repo.countLevels(client, { tenantId, ids: levelIds })) !== levelIds.length) throw invalid('competencies', 'Ada jenjang yang tidak ditemukan.');
      await repo.replaceCompetencies(client, { tenantId, tutorId: id, competencies });
      return { tutor_id: id, competencies: await repo.listCompetencies(client, { tenantId, tutorId: id }) };
    });
  }

  /** MDS-08 Ketersediaan mingguan. Tentor hanya boleh mengubah miliknya sendiri; Admin boleh semua. */
  async function setAvailabilities({ tenantId, id, actor, body }) {
    return db.withTenant(tenantId, async (client) => {
      const current = await repo.findTutorForUpdate(client, { tenantId, id });
      if (!current) throw errors.notFound('Tentor');
      const isTutorOnly = actor.roles.includes(ROLES.TUTOR) && !actor.roles.includes(ROLES.ADMIN);
      if (isTutorOnly && current.user_id !== actor.userId) throw errors.forbidden('Tentor hanya dapat mengubah ketersediaan miliknya sendiri.');
      await repo.replaceAvailabilities(client, { tenantId, tutorId: id, availabilities: body.availabilities, uuid: uuidv7 });
      if (body.unavailable_dates) await repo.replaceUnavailableDates(client, { tenantId, tutorId: id, dates: body.unavailable_dates, uuid: uuidv7 });
      return {
        tutor_id: id,
        availabilities: await repo.listAvailabilities(client, { tenantId, tutorId: id }),
        unavailable_dates: await repo.listUnavailableDates(client, { tenantId, tutorId: id }),
      };
    });
  }

  return { list, get, myProfile, create, update, changeStatus, setCompetencies, setAvailabilities };
}

module.exports = { createTutorsService, present };
