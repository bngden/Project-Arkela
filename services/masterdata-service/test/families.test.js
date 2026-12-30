'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { makeApp, makeDb, makeInternal, staff, TENANT_A, TENANT_B, ID1, ID2, ID3, ROLES } = require('./helpers');
const { createMapsClient } = require('../src/integrations/google-maps');
const { decryptField } = require('../src/crypto');

const PARENT_USER = '66666666-6666-4666-8666-666666666666';
const FAMILY = { id: ID1, name: 'Keluarga Budi', primary_phone: '6281234567890', email: null, parent_user_id: PARENT_USER, lead_source: null, wa_opt_in: true, consent_at: 'now', created_at: 'now' };
const STUDENT = { id: ID2, family_id: ID1, full_name: 'Ani', gender: 'female', birth_date: '2015-01-01', school: 'SD 1', level_id: ID3, grade: '4', user_id: null,
  pedagogical_profile: {}, medical_notes_enc: null, status: 'active', created_at: 'now' };

function famDb({ family = FAMILY, phoneTaken = false, activeStudents = 0, levelOk = true, addresses = [], countAddr = 0, uniqueOnInsert = false } = {}) {
  return makeDb((sql) => {
    if (sql.includes('SELECT 1 FROM families')) return phoneTaken ? [{ x: 1 }] : [];
    if (sql.includes('INSERT INTO families') && uniqueOnInsert) throw Object.assign(new Error('dup'), { code: '23505' });
    if (sql.includes('FROM families WHERE id = $1') && sql.includes('FOR UPDATE')) return family ? [{ id: family.id }] : [];
    if (sql.includes('FROM families WHERE id = $1')) return family ? [family] : [];
    if (sql.includes('FROM families')) return [family, { ...family, id: ID2 }, { ...family, id: ID3 }];
    if (sql.includes('count(*)::int AS n FROM family_addresses')) return [{ n: countAddr }];
    if (sql.includes('FROM family_addresses')) return addresses;
    if (sql.includes("status = 'active'") && sql.includes('count(*)')) return [{ n: activeStudents }];
    if (sql.includes('FROM levels')) return levelOk ? [{ x: 1 }] : [];
    if (sql.includes('FOR UPDATE') && sql.includes('FROM students')) return [{ id: ID2, status: 'inactive' }];
    if (sql.includes('FROM students')) return [STUDENT];
    return [];
  });
}

const goodFetch = (log = []) => async (url) => {
  log.push(url);
  return { ok: true, json: async () => ({ status: 'OK', results: [{ place_id: 'PLACE1', geometry: { location: { lat: -6.2, lng: 106.8 } } }] }) };
};
const badFetch = async () => { throw new Error('network'); };

function appWith({ db = famDb(), internal = makeInternal(), fetchImpl = badFetch, apiKey = 'k' } = {}) {
  // Peta dibangun lewat router bawaan; geocoding diuji terpisah di bawah. Di sini pin manual / tanpa titik.
  return { ...makeApp({ db, internal }), fetchImpl, apiKey };
}

const FAMILY_BODY = { name: 'Keluarga Budi', primary_phone: '0812-3456-7890', consent: true, addresses: [{ address_text: 'Jl. Tebet Raya 10', district: 'Tebet', pin: { latitude: -6.2, longitude: 106.8 } }] };

test('MDS-09: daftar keluarga (staf) dengan paginasi; Tentor 403', async () => {
  const { app, db } = appWith();
  const res = await request(app).get('/api/v1/families?q=Budi&limit=2').set(staff());
  assert.equal(res.body.data.length, 2);
  assert.equal(res.body.next_cursor, ID2);
  assert.equal(db.calls.find((c) => c.sql.includes('FROM families')).params[0], TENANT_A);
  assert.equal((await request(app).get('/api/v1/families').set(staff({ roles: [ROLES.TUTOR] }))).status, 403);
});

test('MDS-10: buat keluarga + alamat dengan consent; pin manual dipakai; alamat pertama menjadi default', async () => {
  const { app, db } = appWith();
  const res = await request(app).post('/api/v1/families').set(staff()).send(FAMILY_BODY);
  assert.equal(res.status, 201);
  const fam = db.calls.find((c) => c.sql.startsWith('INSERT INTO families'));
  assert.ok(fam.sql.includes('consent_at'), 'consent_at tersimpan (UU PDP)');
  assert.equal(fam.params[3], '6281234567890');
  const addr = db.calls.find((c) => c.sql.startsWith('INSERT INTO family_addresses'));
  assert.equal(addr.params[8], true, 'titik dari pin');
  assert.equal(addr.params[9], 106.8);
  assert.equal(addr.params[10], -6.2);
  assert.equal(addr.params[11], true, 'default');
});

test('MDS-10: consent wajib; nomor sudah dipakai 409; geocoding gagal -> alamat tetap tersimpan tanpa titik', async () => {
  const { app, db } = appWith();
  assert.equal((await request(app).post('/api/v1/families').set(staff()).send({ ...FAMILY_BODY, consent: false })).status, 422);
  const { consent: _c, ...noConsent } = FAMILY_BODY;
  assert.equal((await request(app).post('/api/v1/families').set(staff()).send(noConsent)).status, 422);
  const dup = appWith({ db: famDb({ phoneTaken: true }) });
  assert.equal((await request(dup.app).post('/api/v1/families').set(staff()).send(FAMILY_BODY)).status, 409);
  const race = appWith({ db: famDb({ uniqueOnInsert: true }) });
  assert.equal((await request(race.app).post('/api/v1/families').set(staff()).send(FAMILY_BODY)).status, 409);
  const noPin = { ...FAMILY_BODY, addresses: [{ address_text: 'Jl. Tebet Raya 10' }] };
  const res = await request(app).post('/api/v1/families').set(staff()).send(noPin);
  assert.equal(res.status, 201, 'tanpa API key / API gagal tidak menggagalkan pembuatan');
  const addr = db.calls.filter((c) => c.sql.startsWith('INSERT INTO family_addresses')).pop();
  assert.equal(addr.params[8], false);
});

test('MDS-11: detail keluarga + anak; catatan medis dimask; Orang Tua hanya keluarganya sendiri', async () => {
  const db = famDb({ addresses: [{ id: ID3, label: 'Rumah', address_text: 'Jl. A', latitude: -6.2, longitude: 106.8, is_default: true }] });
  const { app } = appWith({ db });
  const own = staff({ userId: PARENT_USER, roles: [ROLES.PARENT] });
  const res = await request(app).get(`/api/v1/families/${ID1}`).set(own);
  assert.equal(res.status, 200);
  assert.equal(res.body.students[0].full_name, 'Ani');
  assert.deepEqual(res.body.addresses[0].point, { latitude: -6.2, longitude: 106.8 });
  const stranger = staff({ userId: '77777777-7777-4777-8777-777777777777', roles: [ROLES.PARENT] });
  assert.equal((await request(app).get(`/api/v1/families/${ID1}`).set(stranger)).status, 404, 'tidak membocorkan keberadaan');
  assert.equal((await request(app).get(`/api/v1/families/${ID1}`).set(staff())).status, 200);
  assert.equal((await request(app).get(`/api/v1/families/${ID1}`).set(staff({ roles: [ROLES.TUTOR] }))).status, 403);
  const other = appWith({ db: famDb({ family: null }) });
  assert.equal((await request(other.app).get(`/api/v1/families/${ID1}`).set(staff({ tenantId: TENANT_B }))).status, 404);
});

test('families/me: orang tua menerima keluarganya lewat user_id token; belum tertaut 404; peran lain 403', async () => {
  const db = makeDb((sql) => {
    if (sql.includes('WHERE parent_user_id = $1')) return [{ id: ID1 }];
    if (sql.includes('FROM families WHERE id')) return [FAMILY];
    if (sql.includes('FROM students')) return [STUDENT];
    return [];
  });
  const { app } = appWith({ db });
  const own = staff({ userId: PARENT_USER, roles: [ROLES.PARENT] });
  const res = await request(app).get('/api/v1/families/me').set(own);
  assert.equal(res.status, 200);
  assert.equal(res.body.id, ID1);
  assert.equal(res.body.students[0].full_name, 'Ani');
  assert.equal(db.calls.find((c) => c.sql.includes('WHERE parent_user_id = $1')).params[0], PARENT_USER);
  assert.equal((await request(app).get('/api/v1/families/me').set(staff())).status, 403);
  assert.equal((await request(app).get('/api/v1/families/me')).status, 401);
  const none = appWith({ db: makeDb(() => []) });
  assert.equal((await request(none.app).get('/api/v1/families/me').set(own)).status, 404);
});

test('MDS-11: catatan medis tidak pernah dikembalikan penuh', async () => {
  const { encryptField } = require('../src/crypto');
  const db = makeDb((sql) => {
    if (sql.includes('FROM families WHERE id')) return [FAMILY];
    if (sql.includes('FROM students')) return [{ ...STUDENT, medical_notes_enc: encryptField('alergi kacang') }];
    return [];
  });
  const { app } = appWith({ db });
  const res = await request(app).get(`/api/v1/families/${ID1}`).set(staff());
  const s = res.body.students[0];
  assert.equal(s.has_medical_notes, true);
  assert.equal(s.medical_notes_enc, undefined);
  assert.ok(!JSON.stringify(res.body).includes('alergi kacang'));
});

test('MDS-12: tambah alamat — default hanya bila belum ada; keluarga tidak ada 404; geocoding gagal needs_pin', async () => {
  const first = appWith({ db: famDb({ countAddr: 0 }) });
  const res = await request(first.app).post(`/api/v1/families/${ID1}/addresses`).set(staff()).send({ address_text: 'Jl. Menteng 5' });
  assert.equal(res.status, 201);
  assert.equal(res.body.needs_pin, true);
  assert.equal(first.db.calls.find((c) => c.sql.startsWith('INSERT INTO family_addresses')).params[11], true);
  const next = appWith({ db: famDb({ countAddr: 1 }) });
  await request(next.app).post(`/api/v1/families/${ID1}/addresses`).set(staff()).send({ address_text: 'Jl. Menteng 5', pin: { latitude: 1, longitude: 2 } });
  assert.equal(next.db.calls.find((c) => c.sql.startsWith('INSERT INTO family_addresses')).params[11], false);
  const nf = appWith({ db: famDb({ family: null }) });
  assert.equal((await request(nf.app).post(`/api/v1/families/${ID1}/addresses`).set(staff()).send({ address_text: 'Jl. Menteng 5' })).status, 404);
  assert.equal((await request(first.app).post(`/api/v1/families/${ID1}/addresses`).set(staff()).send({ address_text: 'x' })).status, 422);
});

test('MDS-13: tambah siswa -> event student.created; catatan medis terenkripsi; tenant dari token', async () => {
  const { app, db } = appWith();
  const res = await request(app).post('/api/v1/students').set(staff()).send({ family_id: ID1, full_name: 'Ani', level_id: ID3, medical_notes: 'alergi kacang', tenant_id: TENANT_B });
  assert.equal(res.status, 201);
  const ins = db.calls.find((c) => c.sql.startsWith('INSERT INTO students'));
  assert.equal(ins.params[1], TENANT_A);
  assert.equal(decryptField(ins.params[10]), 'alergi kacang');
  const outbox = db.calls.find((c) => c.sql.startsWith('INSERT INTO outbox_events'));
  assert.equal(outbox.params[2], 'student.created');
  assert.equal(JSON.parse(outbox.params[3]).data.family_id, ID1);
});

test('MDS-13: melebihi max_active_students -> PLAN_LIMIT_REACHED (kriteria penerimaan), tanpa insert/event', async () => {
  const internal = makeInternal({ limits: { max_branches: null, max_active_tutors: null, max_active_students: 100 } });
  const { app, db } = appWith({ db: famDb({ activeStudents: 100 }), internal });
  const res = await request(app).post('/api/v1/students').set(staff()).send({ family_id: ID1, full_name: 'Ani' });
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'PLAN_LIMIT_REACHED');
  assert.ok(!db.calls.some((c) => c.sql.startsWith('INSERT INTO students')));
  assert.ok(!db.calls.some((c) => c.sql.startsWith('INSERT INTO outbox_events')));
  const ok = appWith({ db: famDb({ activeStudents: 99 }), internal });
  assert.equal((await request(ok.app).post('/api/v1/students').set(staff()).send({ family_id: ID1, full_name: 'Ani' })).status, 201);
});

test('MDS-13: validasi — keluarga/jenjang tidak ada 422, nama kosong, tanggal lahir masa depan', async () => {
  const noFam = appWith({ db: famDb({ family: null }) });
  assert.equal((await request(noFam.app).post('/api/v1/students').set(staff()).send({ family_id: ID1, full_name: 'Ani' })).status, 422);
  const noLevel = appWith({ db: famDb({ levelOk: false }) });
  assert.equal((await request(noLevel.app).post('/api/v1/students').set(staff()).send({ family_id: ID1, full_name: 'Ani', level_id: ID3 })).status, 422);
  const { app } = appWith();
  assert.equal((await request(app).post('/api/v1/students').set(staff()).send({ family_id: ID1, full_name: '' })).status, 422);
  assert.equal((await request(app).post('/api/v1/students').set(staff()).send({ family_id: ID1, full_name: 'Ani', birth_date: '2999-01-01' })).status, 422);
  assert.equal((await request(app).post('/api/v1/students').set(staff({ roles: [ROLES.PARENT] })).send({ family_id: ID1, full_name: 'Ani' })).status, 403);
});

test('MDS-14: ubah siswa & profil pedagogis; mengaktifkan kembali dicek batas paket; tidak ada -> 404', async () => {
  const { app, db } = appWith();
  const res = await request(app).patch(`/api/v1/students/${ID2}`).set(staff()).send({ grade: '5', pedagogical_profile: { gaya_belajar: 'visual' } });
  assert.equal(res.status, 200);
  const upd = db.calls.find((c) => c.sql.startsWith('UPDATE students SET'));
  assert.ok(upd.sql.includes('pedagogical_profile'));
  assert.ok(!db.calls.some((c) => c.sql.includes('pg_advisory_xact_lock')), 'tanpa reaktivasi tidak perlu cek paket');
  const internal = makeInternal({ limits: { max_branches: null, max_active_tutors: null, max_active_students: 10 } });
  const full = appWith({ db: famDb({ activeStudents: 10 }), internal });
  const r2 = await request(full.app).patch(`/api/v1/students/${ID2}`).set(staff()).send({ status: 'active' });
  assert.equal(r2.status, 409);
  assert.equal(r2.body.error.code, 'PLAN_LIMIT_REACHED');
  const gone = appWith({ db: makeDb(() => []) });
  assert.equal((await request(gone.app).patch(`/api/v1/students/${ID2}`).set(staff()).send({ grade: '5' })).status, 404);
  assert.equal((await request(app).patch(`/api/v1/students/${ID2}`).set(staff()).send({})).status, 422);
});

test('MDS-31: klien geocoding — cache per place_id, fallback null saat gagal/tanpa API key', async () => {
  const log = [];
  const maps = createMapsClient({ apiKey: 'k', fetchImpl: goodFetch(log) });
  const a = await maps.geocode('Jl. Tebet Raya 10');
  const b = await maps.geocode('  jl.  tebet raya 10 ');
  assert.deepEqual(a, { place_id: 'PLACE1', lat: -6.2, lng: 106.8 });
  assert.deepEqual(b, a);
  assert.equal(log.length, 1, 'alamat yang sama (dinormalkan) memakai cache');
  await maps.lookupPlaceId('PLACE1');
  assert.equal(log.length, 1, 'place_id yang sudah dikenal memakai cache');
  assert.equal(await createMapsClient({ apiKey: 'k', fetchImpl: badFetch }).geocode('x'), null);
  assert.equal(await createMapsClient({ apiKey: '', fetchImpl: goodFetch(log) }).geocode('x'), null);
  const zero = createMapsClient({ apiKey: 'k', fetchImpl: async () => ({ ok: true, json: async () => ({ status: 'ZERO_RESULTS', results: [] }) }) });
  assert.equal(await zero.geocode('tidak ada'), null);
  const http500 = createMapsClient({ apiKey: 'k', fetchImpl: async () => ({ ok: false, status: 500 }) });
  assert.equal(await http500.geocode('x'), null);
  assert.equal(createMapsClient({ apiKey: '' }).isConfigured(), false);
});
