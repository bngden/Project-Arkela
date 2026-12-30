'use strict';

const { EVENTS } = require('@arkela/contracts');
const { enqueueEvent, errors, uuidv7 } = require('@arkela/common');
const repo = require('./families.repository');
const { encryptField, maskField } = require('../../crypto');
const { createMapsClient } = require('../../integrations/google-maps');
const { fetchPlanLimits, assertWithinLimit, lockTenantScope } = require('../../plan-limits');

const UNIQUE_VIOLATION = '23505';
const invalid = (path, message) => errors.validation({ issues: [{ in: 'body', path, message }] });

/** Catatan medis tidak pernah dikembalikan penuh (data sensitif, NFR-08). */
function presentStudent(row) {
  const { medical_notes_enc: notes, ...rest } = row;
  return { ...rest, has_medical_notes: Boolean(notes), medical_notes_masked: notes ? maskField(notes) : null };
}

function presentAddress(row) {
  const { latitude, longitude, ...rest } = row;
  return { ...rest, point: latitude === null || latitude === undefined ? null : { latitude: Number(latitude), longitude: Number(longitude) } };
}

function createFamiliesService({ db, internal, maps = createMapsClient({}) }) {
  /**
   * Menentukan titik alamat: pin manual > place_id > geokode teks. Geocoding gagal -> tanpa titik
   * (needs_pin=true) agar alamat tetap tersimpan dan pin manual bisa diisi kemudian (SRS Tabel 10.1).
   * Dipanggil SEBELUM transaksi (panggilan jaringan tidak boleh memegang transaksi/kunci).
   */
  async function resolvePoint(a) {
    if (a.pin) return { lat: a.pin.latitude, lng: a.pin.longitude, placeId: a.place_id || null, geocoded: false };
    const hit = a.place_id ? await maps.lookupPlaceId(a.place_id) : await maps.geocode([a.address_text, a.district, a.city].filter(Boolean).join(', '));
    if (!hit) return { lat: null, lng: null, placeId: a.place_id || null, geocoded: false };
    return { lat: hit.lat, lng: hit.lng, placeId: hit.place_id, geocoded: true };
  }

  async function geocodeAll(addresses) {
    return Promise.all(addresses.map(async (a) => ({ a, point: await resolvePoint(a) })));
  }

  async function insertAddresses(client, { tenantId, familyId, resolved, hasDefault }) {
    let defaultSet = hasDefault;
    for (const { a, point } of resolved) {
      const isDefault = a.is_default === true || (!defaultSet && a === resolved[0].a);
      if (isDefault) {
        await repo.clearDefaultAddress(client, { tenantId, familyId });
        defaultSet = true;
      }
      await repo.insertAddress(client, {
        id: uuidv7(), tenantId, familyId, label: a.label, addressText: a.address_text, district: a.district, city: a.city,
        placeId: point.placeId, lat: point.lat, lng: point.lng, isDefault,
      });
    }
  }

  /** MDS-09 */
  async function list(tenantId, q) {
    return db.withTenant(tenantId, async (client) => {
      const rows = await repo.listFamilies(client, { tenantId, ...q });
      const data = rows.slice(0, q.limit);
      return { data, next_cursor: rows.length > q.limit ? data[data.length - 1].id : null };
    });
  }

  /** MDS-10 Buat keluarga + alamat; consent (UU PDP) tersimpan di consent_at. */
  async function create({ tenantId, body }) {
    const resolved = await geocodeAll(body.addresses);
    const id = uuidv7();
    try {
      await db.withTenant(tenantId, async (client) => {
        if (await repo.phoneTaken(client, { tenantId, phone: body.primary_phone })) throw errors.conflict('Nomor sudah terdaftar pada keluarga lain.');
        await repo.insertFamily(client, {
          id, tenantId, name: body.name, primaryPhone: body.primary_phone, email: body.email, leadSource: body.lead_source, waOptIn: body.wa_opt_in,
        });
        await insertAddresses(client, { tenantId, familyId: id, resolved, hasDefault: false });
      });
    } catch (err) {
      if (err.code === UNIQUE_VIOLATION) throw errors.conflict('Nomor sudah terdaftar pada keluarga lain.');
      throw err;
    }
    return get({ tenantId, id, actor: null });
  }

  /** MDS-11 Detail keluarga + anak. Orang tua hanya melihat keluarganya sendiri (parent_user_id = userId token). */
  async function get({ tenantId, id, actor }) {
    return db.withTenant(tenantId, async (client) => {
      const family = await repo.findFamily(client, { tenantId, id });
      const isParentOnly = actor && actor.roles.includes('parent') && !actor.roles.some((r) => ['owner', 'admin'].includes(r));
      // Keluarga milik orang lain dijawab 404 (bukan 403) agar keberadaannya tidak bocor.
      if (!family || (isParentOnly && family.parent_user_id !== actor.userId)) throw errors.notFound('Keluarga');
      const [addresses, students] = await Promise.all([
        repo.listAddresses(client, { tenantId, familyId: id }),
        repo.listStudents(client, { tenantId, familyId: id }),
      ]);
      return { ...family, addresses: addresses.map(presentAddress), students: students.map(presentStudent) };
    });
  }

  /** MDS-12 */
  async function addAddress({ tenantId, familyId, body }) {
    const [resolved] = await geocodeAll([body]);
    return db.withTenant(tenantId, async (client) => {
      if (!(await repo.findFamilyForUpdate(client, { tenantId, id: familyId }))) throw errors.notFound('Keluarga');
      const existing = await repo.countAddresses(client, { tenantId, familyId });
      await insertAddresses(client, { tenantId, familyId, resolved: [resolved], hasDefault: existing > 0 });
      const addresses = await repo.listAddresses(client, { tenantId, familyId });
      return { addresses: addresses.map(presentAddress), needs_pin: resolved.point.lat === null };
    });
  }

  /** MDS-13 Tambah siswa; batas max_active_students dicek (TNT-20) di bawah kunci per tenant; event student.created. */
  async function createStudent({ tenantId, requestId, body }) {
    const limits = await fetchPlanLimits(internal, { tenantId, requestId });
    const id = uuidv7();
    await db.withTenant(tenantId, async (client) => {
      if (!(await repo.findFamilyForUpdate(client, { tenantId, id: body.family_id }))) throw invalid('family_id', 'Keluarga tidak ditemukan.');
      if (body.level_id && !(await repo.levelExists(client, { tenantId, id: body.level_id }))) throw invalid('level_id', 'Jenjang tidak ditemukan.');
      await lockTenantScope(client, 'students', tenantId);
      assertWithinLimit({ limit: limits.max_active_students, used: await repo.countActiveStudents(client, tenantId), name: 'max_active_students' });
      await repo.insertStudent(client, {
        id, tenantId, familyId: body.family_id, fullName: body.full_name, gender: body.gender, birthDate: body.birth_date, school: body.school,
        levelId: body.level_id, grade: body.grade, pedagogicalProfile: body.pedagogical_profile, medicalNotesEnc: encryptField(body.medical_notes),
      });
      await enqueueEvent(client, { producer: 'masterdata', type: EVENTS.STUDENT_CREATED, tenantId, requestId, data: { student_id: id, family_id: body.family_id } });
    });
    return db.withTenant(tenantId, async (client) => presentStudent(await repo.findStudent(client, { tenantId, id })));
  }

  /** MDS-14 Ubah siswa; mengaktifkan kembali siswa nonaktif tunduk pada batas paket yang sama. */
  async function updateStudent({ tenantId, requestId, id, body }) {
    const reactivating = body.status === 'active';
    const limits = reactivating ? await fetchPlanLimits(internal, { tenantId, requestId }) : null;
    return db.withTenant(tenantId, async (client) => {
      const current = await repo.findStudentForUpdate(client, { tenantId, id });
      if (!current) throw errors.notFound('Siswa');
      if (body.level_id && !(await repo.levelExists(client, { tenantId, id: body.level_id }))) throw invalid('level_id', 'Jenjang tidak ditemukan.');
      if (reactivating && current.status !== 'active') {
        await lockTenantScope(client, 'students', tenantId);
        assertWithinLimit({ limit: limits.max_active_students, used: await repo.countActiveStudents(client, tenantId), name: 'max_active_students' });
      }
      const { medical_notes: notes, ...plain } = body;
      const patch = { ...plain };
      if (notes !== undefined) patch.medical_notes_enc = encryptField(notes);
      await repo.updateStudent(client, { tenantId, id, patch });
      return presentStudent(await repo.findStudent(client, { tenantId, id }));
    });
  }

  /** Keluarga milik orang tua yang sedang login; dicari lewat user_id token, bukan input klien. */
  async function mine({ tenantId, actor }) {
    const id = await db.withTenant(tenantId, (client) => repo.findFamilyIdByParent(client, { tenantId, userId: actor.userId }));
    if (!id) throw errors.notFound('Keluarga');
    return get({ tenantId, id, actor });
  }

  return { list, mine, create, get, addAddress, createStudent, updateStudent };
}

module.exports = { createFamiliesService };
