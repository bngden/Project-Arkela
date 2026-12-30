'use strict';

const { EVENTS } = require('@arkela/contracts');
const { enqueueEvent, errors, uuidv7 } = require('@arkela/common');
const repo = require('./internal.repository');
const familiesRepo = require('../families/families.repository');
const { toApi } = require('../academics/academics.service');
const { createMapsClient } = require('../../integrations/google-maps');
const { fetchPlanLimits, assertWithinLimit, lockTenantScope } = require('../../plan-limits');

const UNIQUE_VIOLATION = '23505';

function createInternalService({ db, internal, maps = createMapsClient({}) }) {
  const withTenant = (tenantId, fn) => db.withTenant(tenantId, fn);

  /** MDS-24 */
  async function eligibleTutors(tenantId, q) {
    return withTenant(tenantId, async (client) => ({
      data: await repo.findEligibleTutors(client, {
        tenantId, subjectIds: q.subject_ids, levelId: q.level_id, gender: q.gender, district: q.district, limit: q.limit,
      }),
    }));
  }

  /** MDS-25 */
  async function tutorSummary(tenantId, id) {
    return withTenant(tenantId, async (client) => {
      const row = await repo.findTutorSummary(client, { tenantId, id });
      if (!row) throw errors.notFound('Tentor');
      return row;
    });
  }

  /** MDS-26 */
  async function packageDetail(tenantId, id) {
    return withTenant(tenantId, async (client) => {
      const row = await repo.findPackageDetail(client, { tenantId, id });
      if (!row) throw errors.notFound('Paket');
      return toApi(row);
    });
  }

  async function resolveAddress(a) {
    if (!a) return null;
    if (a.pin) return { a, lat: a.pin.latitude, lng: a.pin.longitude, placeId: a.place_id || null };
    const hit = a.place_id ? await maps.lookupPlaceId(a.place_id) : await maps.geocode([a.address_text, a.district, a.city].filter(Boolean).join(', '));
    return { a, lat: hit ? hit.lat : null, lng: hit ? hit.lng : null, placeId: hit ? hit.place_id : a.place_id || null };
  }

  /**
   * MDS-27 Konversi prospek -> keluarga + siswa. Idempoten berdasarkan lead_id: pemanggilan ulang mengembalikan
   * keluarga/siswa yang sama tanpa membuat duplikat dan tanpa event baru. Batas siswa aktif dicek (TNT-20).
   */
  async function familyWithStudents({ tenantId, requestId, body }) {
    const existing = await withTenant(tenantId, async (client) => {
      const fam = await repo.findFamilyByLead(client, { tenantId, leadId: body.lead_id });
      return fam ? { family_id: fam.id, student_ids: await repo.listStudentIds(client, { tenantId, familyId: fam.id }), created: false } : null;
    });
    if (existing) return existing;

    const limits = await fetchPlanLimits(internal, { tenantId, requestId });
    const resolved = await resolveAddress(body.address);
    const familyId = uuidv7();
    const studentIds = body.students.map(() => uuidv7());
    try {
      await withTenant(tenantId, async (client) => {
        const levelIds = [...new Set(body.students.map((s) => s.level_id).filter(Boolean))];
        if (levelIds.length && !(await repo.levelsExist(client, { tenantId, ids: levelIds }))) {
          throw errors.validation({ issues: [{ in: 'body', path: 'students.level_id', message: 'Ada jenjang yang tidak ditemukan.' }] });
        }
        await lockTenantScope(client, 'students', tenantId);
        assertWithinLimit({
          limit: limits.max_active_students, used: await familiesRepo.countActiveStudents(client, tenantId), adding: body.students.length, name: 'max_active_students',
        });
        await repo.insertFamilyFromLead(client, {
          id: familyId, tenantId, name: body.name, primaryPhone: body.primary_phone, email: body.email, leadId: body.lead_id,
          leadSource: body.lead_source, waOptIn: body.wa_opt_in,
        });
        if (resolved) {
          await familiesRepo.insertAddress(client, {
            id: uuidv7(), tenantId, familyId, label: resolved.a.label, addressText: resolved.a.address_text, district: resolved.a.district,
            city: resolved.a.city, placeId: resolved.placeId, lat: resolved.lat, lng: resolved.lng, isDefault: true,
          });
        }
        for (const [i, s] of body.students.entries()) {
          await familiesRepo.insertStudent(client, {
            id: studentIds[i], tenantId, familyId, fullName: s.full_name, gender: s.gender, birthDate: s.birth_date, school: s.school,
            levelId: s.level_id, grade: s.grade, pedagogicalProfile: {},
          });
          await enqueueEvent(client, { producer: 'masterdata', type: EVENTS.STUDENT_CREATED, tenantId, requestId, data: { student_id: studentIds[i], family_id: familyId } });
        }
      });
    } catch (err) {
      if (err.code === UNIQUE_VIOLATION) {
        // Balapan dengan permintaan lead yang sama -> kembalikan pemenang; bentrok nomor milik keluarga lain -> 409.
        const winner = await withTenant(tenantId, async (client) => {
          const fam = await repo.findFamilyByLead(client, { tenantId, leadId: body.lead_id });
          return fam ? { family_id: fam.id, student_ids: await repo.listStudentIds(client, { tenantId, familyId: fam.id }), created: false } : null;
        });
        if (winner) return winner;
        throw errors.conflict('Nomor sudah terdaftar pada keluarga lain.');
      }
      throw err;
    }
    return { family_id: familyId, student_ids: studentIds, created: true, needs_pin: Boolean(resolved && resolved.lat === null) };
  }

  /** MDS-28 */
  async function familyContacts(tenantId, id) {
    return withTenant(tenantId, async (client) => {
      const row = await repo.findContacts(client, { tenantId, id });
      if (!row) throw errors.notFound('Keluarga');
      // student_ids dipakai CRM & Contract untuk memeriksa kepemilikan siswa saat membuat kontrak.
      const studentIds = await repo.listStudentIds(client, { tenantId, familyId: row.id });
      return { family_id: row.id, name: row.name, phone: row.primary_phone, email: row.email, wa_opt_in: row.wa_opt_in, parent_user_id: row.parent_user_id, student_ids: studentIds };
    });
  }

  /** MDS-29 */
  async function familyAddress(tenantId, id) {
    return withTenant(tenantId, async (client) => {
      const row = await repo.findAddress(client, { tenantId, id });
      if (!row) throw errors.notFound('Alamat');
      const { latitude, longitude, ...rest } = row;
      return { ...rest, point: latitude === null ? null : { latitude: Number(latitude), longitude: Number(longitude) } };
    });
  }

  /** Akun login -> profil tentor. Dipakai Scheduling & Attendance untuk memeriksa kepemilikan sesi. */
  async function tutorByUser(tenantId, userId) {
    return withTenant(tenantId, async (client) => {
      const row = await repo.findTutorByUser(client, { tenantId, userId });
      if (!row) throw errors.notFound('Tentor');
      return { tutor_id: row.id, user_id: row.user_id, status: row.status };
    });
  }

  /** Akun orang tua -> keluarga beserta siswanya. */
  async function familiesByParent(tenantId, userId) {
    return withTenant(tenantId, async (client) => {
      const rows = await repo.listFamiliesByParent(client, { tenantId, userId });
      if (!rows.length) throw errors.notFound('Keluarga');
      return {
        family_ids: [...new Set(rows.map((r) => r.family_id))],
        student_ids: rows.map((r) => r.student_id).filter(Boolean),
      };
    });
  }

  /** Akun siswa -> profil siswa. */
  async function studentsByUser(tenantId, userId) {
    return withTenant(tenantId, async (client) => {
      const studentIds = await repo.listStudentIdsByUser(client, { tenantId, userId });
      if (!studentIds.length) throw errors.notFound('Siswa');
      return { student_ids: studentIds };
    });
  }

  return {
    eligibleTutors, tutorSummary, packageDetail, familyWithStudents, familyContacts, familyAddress,
    tutorByUser, familiesByParent, studentsByUser,
  };
}

module.exports = { createInternalService };
