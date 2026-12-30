'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { makeApp, makeDb, makeInternal, staff, svc, bearer, serviceToken, TENANT_A, TENANT_B, ID1, ID2, ID3 } = require('./helpers');
const { createLogger } = require('@arkela/common');
const { buildHandlers } = require('../src/events/handlers');
const { DEFAULT_LEVELS, DEFAULT_SUBJECTS } = require('../src/events/default-master');

const LEAD = '88888888-8888-4888-8888-888888888888';

test('MDS-24: tentor laki-laki tidak muncul untuk gender=female (filter di SQL, kriteria penerimaan)', async () => {
  const db = makeDb((sql, p) => (sql.includes('FROM tutors t') ? [{ id: ID1, full_name: 'Rina', gender: 'female', tier_id: null, rating: null, service_districts: ['tebet'] }].filter(() => p[3] === 'female') : []));
  const { app } = makeApp({ db });
  const res = await request(app).get(`/internal/tutors/eligible?subject_ids=${ID1},${ID2}&level_id=${ID3}&gender=female&district=Tebet`).set(svc());
  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 1);
  const q = db.calls.find((c) => c.sql.includes('FROM tutors t'));
  assert.ok(q.sql.includes("t.status = 'approved'"));
  assert.ok(q.sql.includes('cardinality($2::uuid[])'), 'harus menguasai SEMUA mapel');
  assert.deepEqual(q.params.slice(0, 5), [TENANT_A, [ID1, ID2], ID3, 'female', 'tebet']);
  const male = await request(app).get(`/internal/tutors/eligible?subject_ids=${ID1}&level_id=${ID3}&gender=male`).set(svc());
  assert.equal(male.body.data.length, 0);
});

test('MDS-24: hasil tidak memuat alamat/nomor (privasi tiket Bursa); parameter wajib; subject_ids berulang', async () => {
  const { app, db } = makeApp({ db: makeDb(() => []) });
  await request(app).get(`/internal/tutors/eligible?subject_ids=${ID1}&subject_ids=${ID2}&level_id=${ID3}`).set(svc());
  const q = db.calls.find((c) => c.sql.includes('FROM tutors t'));
  assert.ok(!/phone|domicile|bank|nik/.test(q.sql.split('FROM')[0]), 'kolom sensitif tidak dipilih');
  assert.deepEqual(q.params[1], [ID1, ID2]);
  assert.equal((await request(app).get(`/internal/tutors/eligible?level_id=${ID3}`).set(svc())).status, 422);
  assert.equal((await request(app).get(`/internal/tutors/eligible?subject_ids=x&level_id=${ID3}`).set(svc())).status, 422);
});

test('MDS-24: tanpa level_id mencocokkan mapel di jenjang apa pun', async () => {
  const { app, db } = makeApp({ db: makeDb(() => []) });
  assert.equal((await request(app).get(`/internal/tutors/eligible?subject_ids=${ID1}`).set(svc())).status, 200);
  const q = db.calls.find((c) => c.sql.includes('FROM tutors t'));
  assert.ok(q.sql.includes('$3::uuid IS NULL OR c.level_id = $3'));
  assert.equal(q.params[2], null);
});

test('MDS-25: data tentor ringkas; tenant lain/tidak ada -> 404', async () => {
  const row = { id: ID1, user_id: ID2, full_name: 'Rina', gender: 'female', phone: '6281', email: null, status: 'approved', tier_id: null, tier_code: 'T1', tier_name: 'Senior' };
  const { app, db } = makeApp({ db: makeDb(() => [row]) });
  const res = await request(app).get(`/internal/tutors/${ID1}`).set(svc());
  assert.equal(res.status, 200);
  assert.equal(res.body.tier_code, 'T1');
  assert.deepEqual(db.calls.find((c) => c.sql.includes('FROM tutors t')).params, [ID1, TENANT_A]);
  const none = makeApp({ db: makeDb(() => []) });
  assert.equal((await request(none.app).get(`/internal/tutors/${ID1}`).set(svc(TENANT_B))).status, 404);
});

test('MDS-26: detail paket untuk kontrak (uang angka); tidak ada -> 404', async () => {
  const row = { id: ID1, code: 'P1', name: 'Privat', class_type: 'private', max_students: 1, mode: null, billing_scheme: 'prepaid', session_duration_min: 90, quota_sessions: 8,
    price_per_session: '150000', tutor_fee_per_session: '90000', transport_fee: '0', transport_billing: 'none', registration_fee: '0', is_active: true, subject_ids: [ID2] };
  const { app } = makeApp({ db: makeDb(() => [row]) });
  const res = await request(app).get(`/internal/packages/${ID1}`).set(svc());
  assert.equal(res.body.price_per_session, 150000);
  assert.deepEqual(res.body.subject_ids, [ID2]);
  const none = makeApp({ db: makeDb(() => []) });
  assert.equal((await request(none.app).get(`/internal/packages/${ID1}`).set(svc())).status, 404);
});

const LEAD_BODY = { lead_id: LEAD, name: 'Keluarga Budi', primary_phone: '0812-3456-7890', students: [{ full_name: 'Ani', level_id: ID3 }, { full_name: 'Budi Jr' }],
  address: { address_text: 'Jl. Tebet Raya 10', pin: { latitude: -6.2, longitude: 106.8 } } };

function leadDb({ existingFamily = null, activeStudents = 0, uniqueOnInsert = false } = {}) {
  return makeDb((sql) => {
    if (sql.includes('FROM families WHERE tenant_id = $1 AND lead_id')) return existingFamily ? [{ id: existingFamily }] : [];
    if (sql.includes('SELECT id FROM students')) return [{ id: ID2 }, { id: ID3 }];
    if (sql.includes('count(*)::int AS n FROM levels')) return [{ n: 1 }];
    if (sql.includes("status = 'active'") && sql.includes('count(*)')) return [{ n: activeStudents }];
    if (sql.includes('INSERT INTO families') && uniqueOnInsert) throw Object.assign(new Error('dup'), { code: '23505' });
    return [];
  });
}

test('MDS-27: konversi prospek -> keluarga + alamat + siswa + event student.created per siswa', async () => {
  const { app, db } = makeApp({ db: leadDb() });
  const res = await request(app).post('/internal/families-with-students').set(svc()).send(LEAD_BODY);
  assert.equal(res.status, 201);
  assert.equal(res.body.created, true);
  assert.equal(res.body.student_ids.length, 2);
  const fam = db.calls.find((c) => c.sql.startsWith('INSERT INTO families'));
  assert.equal(fam.params[5], LEAD, 'lead_id disimpan');
  assert.equal(db.calls.filter((c) => c.sql.startsWith('INSERT INTO students')).length, 2);
  const events = db.calls.filter((c) => c.sql.startsWith('INSERT INTO outbox_events'));
  assert.equal(events.length, 2);
  assert.ok(events.every((e) => e.params[2] === 'student.created'));
  assert.equal(db.state.commits >= 1, true);
});

test('MDS-27: idempoten — lead_id sama mengembalikan keluarga yang sama tanpa insert/event/panggilan paket', async () => {
  const internal = makeInternal();
  const { app, db } = makeApp({ db: leadDb({ existingFamily: ID1 }), internal });
  const res = await request(app).post('/internal/families-with-students').set(svc()).send(LEAD_BODY);
  assert.equal(res.status, 200);
  assert.deepEqual([res.body.family_id, res.body.created], [ID1, false]);
  assert.ok(!db.calls.some((c) => /^INSERT/.test(c.sql)));
  assert.equal(internal.calls.length, 0);
});

test('MDS-27: balapan lead yang sama -> pemenang dikembalikan; bentrok nomor lain -> 409; batas siswa -> PLAN_LIMIT_REACHED', async () => {
  let n = 0;
  const raceDb = makeDb((sql) => {
    if (sql.includes('FROM families WHERE tenant_id = $1 AND lead_id')) { n += 1; return n === 1 ? [] : [{ id: ID1 }]; }
    if (sql.includes('SELECT id FROM students')) return [{ id: ID2 }];
    if (sql.includes('count(*)::int AS n FROM levels')) return [{ n: 1 }];
    if (sql.includes("status = 'active'") && sql.includes('count(*)')) return [{ n: 0 }];
    if (sql.includes('INSERT INTO families')) throw Object.assign(new Error('dup'), { code: '23505' });
    return [];
  });
  const race = makeApp({ db: raceDb });
  const r1 = await request(race.app).post('/internal/families-with-students').set(svc()).send(LEAD_BODY);
  assert.deepEqual([r1.status, r1.body.family_id, r1.body.created], [200, ID1, false]);
  const conflict = makeApp({ db: leadDb({ uniqueOnInsert: true }) });
  assert.equal((await request(conflict.app).post('/internal/families-with-students').set(svc()).send(LEAD_BODY)).status, 409);
  const internal = makeInternal({ limits: { max_branches: null, max_active_tutors: null, max_active_students: 2 } });
  const limited = makeApp({ db: leadDb({ activeStudents: 1 }), internal });
  const r3 = await request(limited.app).post('/internal/families-with-students').set(svc()).send(LEAD_BODY);
  assert.equal(r3.status, 409);
  assert.equal(r3.body.error.code, 'PLAN_LIMIT_REACHED');
  assert.ok(!limited.db.calls.some((c) => c.sql.startsWith('INSERT INTO families')));
});

test('MDS-27: validasi — tanpa siswa / lead_id salah -> 422', async () => {
  const { app } = makeApp({ db: leadDb() });
  assert.equal((await request(app).post('/internal/families-with-students').set(svc()).send({ ...LEAD_BODY, students: [] })).status, 422);
  assert.equal((await request(app).post('/internal/families-with-students').set(svc()).send({ ...LEAD_BODY, lead_id: 'x' })).status, 422);
});

test('MDS-28: kontak orang tua (WA, nama, opt-in); keluarga tenant lain 404', async () => {
  const row = { id: ID1, name: 'Keluarga Budi', primary_phone: '6281234567890', email: null, wa_opt_in: false, parent_user_id: ID2 };
  const { app, db } = makeApp({ db: makeDb((sql) => (sql.includes('FROM students') ? [{ id: ID3 }] : [row])) });
  const res = await request(app).get(`/internal/families/${ID1}/contacts`).set(svc());
  assert.deepEqual(res.body, { family_id: ID1, name: 'Keluarga Budi', phone: '6281234567890', email: null, wa_opt_in: false, parent_user_id: ID2, student_ids: [ID3] });
  assert.deepEqual(db.calls.find((c) => c.sql.includes('FROM families')).params, [ID1, TENANT_A]);
  const none = makeApp({ db: makeDb(() => []) });
  assert.equal((await request(none.app).get(`/internal/families/${ID1}/contacts`).set(svc(TENANT_B))).status, 404);
});

test('MDS-29: alamat + titik koordinat sebagai acuan geofence', async () => {
  const row = { id: ID1, family_id: ID2, label: 'Rumah', address_text: 'Jl. A', district: 'Tebet', city: 'Jakarta', place_id: 'P', is_default: true, latitude: -6.2, longitude: 106.8 };
  const { app } = makeApp({ db: makeDb(() => [row]) });
  const res = await request(app).get(`/internal/family-addresses/${ID1}`).set(svc());
  assert.deepEqual(res.body.point, { latitude: -6.2, longitude: 106.8 });
  const noPoint = makeApp({ db: makeDb(() => [{ ...row, latitude: null, longitude: null }]) });
  assert.equal((await request(noPoint.app).get(`/internal/family-addresses/${ID1}`).set(svc())).body.point, null);
  const none = makeApp({ db: makeDb(() => []) });
  assert.equal((await request(none.app).get(`/internal/family-addresses/${ID1}`).set(svc())).status, 404);
});

test('MDS-24..29: hak akses — token pengguna 403, scope salah 403, tanpa token 401, tanpa tenant 400', async () => {
  const { app } = makeApp({ db: makeDb(() => []) });
  const paths = [
    ['get', `/internal/tutors/eligible?subject_ids=${ID1}&level_id=${ID3}`], ['get', `/internal/tutors/${ID1}`], ['get', `/internal/packages/${ID1}`],
    ['post', '/internal/families-with-students'], ['get', `/internal/families/${ID1}/contacts`], ['get', `/internal/family-addresses/${ID1}`],
  ];
  for (const [m, p] of paths) {
    assert.equal((await request(app)[m](p)).status, 401, `${p} tanpa token`);
    assert.equal((await request(app)[m](p).set(staff())).status, 403, `${p} token pengguna`);
    assert.equal((await request(app)[m](p).set({ ...bearer(serviceToken('reports:read')), 'X-Tenant-Id': TENANT_A })).status, 403, `${p} scope salah`);
    assert.equal((await request(app)[m](p).set(bearer(serviceToken()))).status, 400, `${p} tanpa tenant`);
  }
});

const BY_USER = ['/internal/tutors/by-user', '/internal/families/by-parent-user', '/internal/students/by-user'];

test('by-user: tentor dicari lewat user_id dan tenant; tidak ada -> 404', async () => {
  const { app, db } = makeApp({ db: makeDb(() => [{ id: ID1, user_id: ID2, status: 'approved' }]) });
  const res = await request(app).get(`/internal/tutors/by-user/${ID2}`).set(svc());
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { tutor_id: ID1, user_id: ID2, status: 'approved' });
  assert.deepEqual(db.calls.find((c) => c.sql.includes('FROM tutors')).params, [ID2, TENANT_A]);
  const none = makeApp({ db: makeDb(() => []) });
  assert.equal((await request(none.app).get(`/internal/tutors/by-user/${ID2}`).set(svc(TENANT_B))).status, 404);
});

test('by-parent-user: keluarga tanpa duplikat beserta siswa; keluarga tanpa siswa tetap terbaca', async () => {
  const rows = [{ family_id: ID1, student_id: ID2 }, { family_id: ID1, student_id: ID3 }, { family_id: LEAD, student_id: null }];
  const { app, db } = makeApp({ db: makeDb(() => rows) });
  const res = await request(app).get(`/internal/families/by-parent-user/${ID2}`).set(svc());
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { family_ids: [ID1, LEAD], student_ids: [ID2, ID3] });
  assert.deepEqual(db.calls.find((c) => c.sql.includes('FROM families f')).params, [ID2, TENANT_A]);
  const none = makeApp({ db: makeDb(() => []) });
  assert.equal((await request(none.app).get(`/internal/families/by-parent-user/${ID2}`).set(svc())).status, 404);
});

test('by-user: siswa dicari lewat user_id; tidak ada -> 404', async () => {
  const { app, db } = makeApp({ db: makeDb(() => [{ id: ID1 }]) });
  const res = await request(app).get(`/internal/students/by-user/${ID2}`).set(svc());
  assert.deepEqual(res.body, { student_ids: [ID1] });
  assert.deepEqual(db.calls.find((c) => c.sql.includes('FROM students')).params, [ID2, TENANT_A]);
  const none = makeApp({ db: makeDb(() => []) });
  assert.equal((await request(none.app).get(`/internal/students/by-user/${ID2}`).set(svc())).status, 404);
});

test('by-user: hanya token layanan dengan tenant, dan userId harus UUID', async () => {
  const { app } = makeApp();
  for (const base of BY_USER) {
    const path = `${base}/${ID1}`;
    assert.equal((await request(app).get(path)).status, 401, `${path} tanpa token`);
    assert.equal((await request(app).get(path).set(staff())).status, 403, `${path} token pengguna`);
    assert.equal((await request(app).get(path).set(bearer(serviceToken()))).status, 400, `${path} tanpa tenant`);
    assert.equal((await request(app).get(`${base}/bukan-uuid`).set(svc())).status, 422, `${path} userId salah`);
  }
});

const logger = createLogger({ service: 'md-ev-test', level: 'silent' });
const runHandler = (db, event) => db.withTenant(event.tenant_id, (client) => buildHandlers({})['tenant.created'](event, { client, logger }));
const createdEvent = { type: 'tenant.created', tenant_id: TENANT_A, data: { tenant_id: TENANT_A, slug: 'demo' } };

test('MDS-30: tenant.created menyalin jenjang & mapel default ke tenant baru', async () => {
  const db = makeDb(() => []);
  await runHandler(db, createdEvent);
  const levels = db.calls.filter((c) => c.sql.startsWith('INSERT INTO levels'));
  const subjects = db.calls.filter((c) => c.sql.startsWith('INSERT INTO subjects'));
  assert.equal(levels.length, DEFAULT_LEVELS.length);
  assert.equal(subjects.length, DEFAULT_SUBJECTS.length);
  assert.ok([...levels, ...subjects].every((c) => c.params[1] === TENANT_A));
});

test('MDS-30: idempoten — tenant yang sudah punya levels dilewati', async () => {
  const db = makeDb((sql) => (sql.includes('SELECT 1 FROM levels') ? [{ x: 1 }] : []));
  await runHandler(db, createdEvent);
  assert.ok(!db.calls.some((c) => c.sql.startsWith('INSERT')));
});

test('handler event tetap sama persis dengan SUBSCRIPTIONS.masterdata', () => {
  assert.deepEqual(Object.keys(buildHandlers({})), ['tenant.created']);
});
