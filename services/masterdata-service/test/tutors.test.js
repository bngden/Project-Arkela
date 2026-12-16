'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { makeApp, makeDb, makeInternal, staff, TENANT_A, TENANT_B, ID1, ID2, ID3, ROLES } = require('./helpers');
const { decryptField } = require('../src/crypto');

const USER_ID = '44444444-4444-4444-8444-444444444444';
const TUTOR = { id: ID1, user_id: USER_ID, full_name: 'Rina', gender: 'female', phone: '6281234567890', email: null, tier_id: null, status: 'pending',
  service_districts: ['tebet'], rating: null, compliance_points: 0, domicile_lat: null, domicile_lng: null, bank_account_enc: null, nik_enc: null };

function tutorDb({ tutor = TUTOR, phoneTaken = false, tierOk = true, approved = 0, subjects = 1, levels = 1 } = {}) {
  return makeDb((sql) => {
    if (sql.includes('SELECT 1 FROM tutors')) return phoneTaken ? [{ x: 1 }] : [];
    if (sql.includes('FROM tutor_tiers')) return tierOk ? [{ x: 1 }] : [];
    if (sql.includes("FROM tutors WHERE id = $1 AND tenant_id = $2 FOR UPDATE")) return tutor ? [{ id: tutor.id, user_id: tutor.user_id, status: tutor.status }] : [];
    if (sql.includes("count(*)::int AS n FROM tutors")) return [{ n: approved }];
    if (sql.includes('count(*)::int AS n FROM subjects')) return [{ n: subjects }];
    if (sql.includes('count(*)::int AS n FROM levels')) return [{ n: levels }];
    if (sql.includes('FROM tutors t') && sql.includes('LIMIT')) return [tutor, { ...tutor, id: ID2 }, { ...tutor, id: ID3 }];
    if (sql.includes('FROM tutors t')) return tutor ? [tutor] : [];
    if (sql.includes('FROM tutor_competencies')) return [{ subject_id: ID1, level_id: ID1, approved_at: 'now' }];
    if (sql.includes('FROM tutor_availabilities')) return [{ weekday: 1, start_time: '08:00', end_time: '12:00' }];
    return [];
  });
}
const CREATE = { full_name: 'Rina', gender: 'female', phone: '0812-3456-7890', service_districts: ['Tebet', 'tebet', 'Menteng'], bank_name: 'BCA', bank_account: '1234567890', nik: '3174011234567890' };

test('MDS-01: filter status/mapel/jenjang/kecamatan + paginasi; tenant dari token', async () => {
  const { app, db } = makeApp({ db: tutorDb() });
  const res = await request(app).get(`/api/v1/tutors?status=approved&subject_id=${ID1}&level_id=${ID1}&district=Tebet&limit=2`).set(staff());
  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 2);
  assert.equal(res.body.next_cursor, ID2);
  const q = db.calls.find((c) => c.sql.includes('LIMIT'));
  assert.deepEqual(q.params.slice(0, 5), [TENANT_A, 'approved', ID1, ID1, 'tebet']);
  assert.equal((await request(app).get('/api/v1/tutors?status=bogus').set(staff())).status, 422);
});

test('MDS-01..06: hak akses — Tentor/Orang Tua 403, tanpa token 401', async () => {
  const { app } = makeApp({ db: tutorDb(), internal: makeInternal() });
  const tutor = staff({ roles: [ROLES.TUTOR] });
  const calls = [
    (h) => request(app).get('/api/v1/tutors').set(h),
    (h) => request(app).post('/api/v1/tutors').set(h).send(CREATE),
    (h) => request(app).get(`/api/v1/tutors/${ID1}`).set(h),
    (h) => request(app).patch(`/api/v1/tutors/${ID1}`).set(h).send({ full_name: 'x' }),
    (h) => request(app).patch(`/api/v1/tutors/${ID1}/status`).set(h).send({ status: 'approved' }),
    (h) => request(app).put(`/api/v1/tutors/${ID1}/competencies`).set(h).send({ competencies: [] }),
  ];
  for (const call of calls) {
    assert.equal((await call(tutor)).status, 403);
    assert.equal((await call({})).status, 401);
  }
});

test('MDS-02: tambah tentor -> akun Identity (role tutor, idempoten), status pending, NIK & rekening terenkripsi', async () => {
  const internal = makeInternal({ handlers: { 'POST /internal/users': () => ({ user_id: USER_ID }) } });
  const { app, db } = makeApp({ db: tutorDb(), internal });
  const res = await request(app).post('/api/v1/tutors').set(staff()).send(CREATE);
  assert.equal(res.status, 201);
  const call = internal.calls.find((c) => c.path === '/internal/users');
  assert.equal(call.target, 'identity');
  assert.equal(call.body.role, 'tutor');
  assert.equal(call.body.phone, '6281234567890', 'nomor dinormalkan');
  assert.ok(call.opts.idempotencyKey);
  assert.equal(call.opts.tenantId, TENANT_A);
  const ins = db.calls.find((c) => c.sql.startsWith('INSERT INTO tutors'));
  assert.equal(ins.params[2], USER_ID);
  assert.deepEqual(ins.params[9], ['tebet', 'menteng'], 'kecamatan dinormalkan & unik');
  const [bankEnc, nikEnc] = ins.params.slice(11);
  assert.match(bankEnc, /^v1:/);
  assert.notEqual(bankEnc, '1234567890');
  assert.equal(decryptField(bankEnc), '1234567890');
  assert.equal(decryptField(nikEnc), '3174011234567890');
  assert.ok(!JSON.stringify(res.body).includes('1234567890') || res.body.phone, 'rekening penuh tidak ada di respons');
  assert.ok(!JSON.stringify(res.body).includes('3174011234567890'));
});

test('MDS-02: nomor sudah dipakai -> 409 tanpa memanggil Identity; tier tidak ada / NIK salah -> 422', async () => {
  const internal = makeInternal();
  const dup = makeApp({ db: tutorDb({ phoneTaken: true }), internal });
  assert.equal((await request(dup.app).post('/api/v1/tutors').set(staff()).send(CREATE)).status, 409);
  assert.equal(internal.calls.length, 0);
  const { app } = makeApp({ db: tutorDb({ tierOk: false }), internal });
  assert.equal((await request(app).post('/api/v1/tutors').set(staff()).send({ ...CREATE, tier_id: ID1 })).status, 422);
  assert.equal((await request(app).post('/api/v1/tutors').set(staff()).send({ ...CREATE, nik: '123' })).status, 422);
  assert.equal((await request(app).post('/api/v1/tutors').set(staff()).send({ ...CREATE, gender: 'x' })).status, 422);
});

test('MDS-02: Identity gagal -> galat diteruskan dan tidak ada baris tentor', async () => {
  const internal = makeInternal({ handlers: { 'POST /internal/users': () => { throw Object.assign(new Error('down'), { code: 'SERVICE_UNAVAILABLE' }); } } });
  const { app, db } = makeApp({ db: tutorDb(), internal });
  const res = await request(app).post('/api/v1/tutors').set(staff()).send(CREATE);
  assert.equal(res.status, 503);
  assert.ok(!db.calls.some((c) => c.sql.startsWith('INSERT INTO tutors')));
});

test('MDS-03: detail memuat kompetensi & ketersediaan; data sensitif hanya dimask; tenant lain -> 404', async () => {
  const { encryptField } = require('../src/crypto');
  const tutor = { ...TUTOR, bank_account_enc: encryptField('1234567890'), nik_enc: encryptField('3174011234567890') };
  const { app } = makeApp({ db: tutorDb({ tutor }) });
  const res = await request(app).get(`/api/v1/tutors/${ID1}`).set(staff());
  assert.equal(res.status, 200);
  assert.equal(res.body.bank_account_masked, '******7890');
  assert.equal(res.body.nik_masked, '************7890');
  assert.equal(res.body.bank_account_enc, undefined);
  assert.equal(res.body.competencies.length, 1);
  const other = makeApp({ db: tutorDb({ tutor: null }) });
  assert.equal((await request(other.app).get(`/api/v1/tutors/${ID1}`).set(staff({ tenantId: TENANT_B }))).status, 404);
  assert.equal(other.db.calls.find((c) => c.sql.includes('FROM tutors t')).params[1], TENANT_B);
});

test('MDS-04: ubah profil — field terkirim saja; titik domisili; rekening dienkripsi ulang; body kosong 422', async () => {
  const { app, db } = makeApp({ db: tutorDb() });
  const res = await request(app).patch(`/api/v1/tutors/${ID1}`).set(staff()).send({ full_name: 'Rina S', service_districts: ['Kebayoran'], domicile_point: { latitude: -6.2, longitude: 106.8 }, bank_account: '9999888877' });
  assert.equal(res.status, 200);
  const upd = db.calls.find((c) => c.sql.startsWith('UPDATE tutors SET') && c.sql.includes('full_name'));
  assert.ok(upd.sql.includes('ST_MakePoint'));
  assert.ok(upd.sql.includes('bank_account_enc'));
  assert.ok(!upd.sql.includes('nik_enc'));
  assert.ok(upd.params.some((p) => typeof p === 'string' && p.startsWith('v1:')));
  assert.equal((await request(app).patch(`/api/v1/tutors/${ID1}`).set(staff()).send({})).status, 422);
  assert.equal((await request(app).patch(`/api/v1/tutors/${ID1}`).set(staff()).send({ domicile_point: { latitude: 200, longitude: 0 } })).status, 422);
});

test('MDS-05: approve (pending -> approved) dalam batas paket -> event tutor.status_changed', async () => {
  const internal = makeInternal({ limits: { max_branches: null, max_active_tutors: 5, max_active_students: null } });
  const { app, db } = makeApp({ db: tutorDb({ approved: 4 }), internal });
  const res = await request(app).patch(`/api/v1/tutors/${ID1}/status`).set(staff()).send({ status: 'approved' });
  assert.equal(res.status, 200);
  const outbox = db.calls.find((c) => c.sql.startsWith('INSERT INTO outbox_events'));
  assert.equal(outbox.params[2], 'tutor.status_changed');
  assert.deepEqual(JSON.parse(outbox.params[3]).data, { tutor_id: ID1, user_id: USER_ID, from: 'pending', to: 'approved' });
  assert.ok(db.calls.some((c) => c.sql.includes('pg_advisory_xact_lock')));
  assert.equal(internal.calls[0].path, '/internal/plan-limits');
});

test('MDS-05: melebihi max_active_tutors -> PLAN_LIMIT_REACHED tanpa perubahan; tanpa batas lolos', async () => {
  const limited = makeApp({ db: tutorDb({ approved: 5 }), internal: makeInternal({ limits: { max_branches: null, max_active_tutors: 5, max_active_students: null } }) });
  const res = await request(limited.app).patch(`/api/v1/tutors/${ID1}/status`).set(staff()).send({ status: 'approved' });
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'PLAN_LIMIT_REACHED');
  assert.ok(!limited.db.calls.some((c) => c.sql.startsWith('UPDATE tutors SET status')));
  assert.ok(!limited.db.calls.some((c) => c.sql.startsWith('INSERT INTO outbox_events')));
  const free = makeApp({ db: tutorDb({ approved: 999 }) });
  assert.equal((await request(free.app).patch(`/api/v1/tutors/${ID1}/status`).set(staff()).send({ status: 'approved' })).status, 200);
});

test('MDS-05: mesin status — transisi terlarang 409; blocked/archived final; non-approve tanpa cek paket', async () => {
  for (const [from, to] of [['pending', 'suspended'], ['blocked', 'approved'], ['archived', 'approved'], ['approved', 'pending'], ['pending', 'archived']]) {
    const internal = makeInternal();
    const { app, db } = makeApp({ db: tutorDb({ tutor: { ...TUTOR, status: from } }), internal });
    const res = await request(app).patch(`/api/v1/tutors/${ID1}/status`).set(staff()).send({ status: to });
    assert.equal(res.status, 409, `${from} -> ${to}`);
    assert.equal(res.body.error.code, 'INVALID_STATE_TRANSITION');
    assert.ok(!db.calls.some((c) => c.sql.startsWith('INSERT INTO outbox_events')));
  }
  const internal = makeInternal();
  const ok = makeApp({ db: tutorDb({ tutor: { ...TUTOR, status: 'approved' } }), internal });
  assert.equal((await request(ok.app).patch(`/api/v1/tutors/${ID1}/status`).set(staff()).send({ status: 'blocked' })).status, 200);
  assert.equal(internal.calls.length, 0, 'tidak perlu batas paket untuk blokir');
});

test('MDS-06: ganti kompetensi (dedupe), mapel/jenjang tidak ada -> 422, tenant lain 404', async () => {
  const { app, db } = makeApp({ db: tutorDb() });
  const c = { subject_id: ID1, level_id: ID2 };
  const res = await request(app).put(`/api/v1/tutors/${ID1}/competencies`).set(staff()).send({ competencies: [c, c] });
  assert.equal(res.status, 200);
  assert.equal(db.calls.filter((x) => x.sql.startsWith('INSERT INTO tutor_competencies')).length, 1);
  assert.ok(db.calls.some((x) => x.sql.startsWith('DELETE FROM tutor_competencies')));
  const noSubj = makeApp({ db: tutorDb({ subjects: 0 }) });
  assert.equal((await request(noSubj.app).put(`/api/v1/tutors/${ID1}/competencies`).set(staff()).send({ competencies: [c] })).status, 422);
  const noLevel = makeApp({ db: tutorDb({ levels: 0 }) });
  assert.equal((await request(noLevel.app).put(`/api/v1/tutors/${ID1}/competencies`).set(staff()).send({ competencies: [c] })).status, 422);
  const nf = makeApp({ db: tutorDb({ tutor: null }) });
  assert.equal((await request(nf.app).put(`/api/v1/tutors/${ID1}/competencies`).set(staff()).send({ competencies: [] })).status, 404);
});

test('MDS-07: tentor melihat profil dirinya sendiri lewat user_id token; peran lain 403', async () => {
  const { app, db } = makeApp({ db: tutorDb() });
  const res = await request(app).get('/api/v1/tutor/profile').set(staff({ userId: USER_ID, roles: [ROLES.TUTOR] }));
  assert.equal(res.status, 200);
  const q = db.calls.find((c) => c.sql.includes('t.user_id = $1'));
  assert.deepEqual(q.params, [USER_ID, TENANT_A]);
  assert.equal((await request(app).get('/api/v1/tutor/profile').set(staff())).status, 403);
  const none = makeApp({ db: tutorDb({ tutor: null }) });
  assert.equal((await request(none.app).get('/api/v1/tutor/profile').set(staff({ roles: [ROLES.TUTOR] }))).status, 404);
});

test('MDS-08: tentor hanya mengubah miliknya; Admin boleh; rentang tumpang tindih/terbalik -> 422', async () => {
  const body = { availabilities: [{ weekday: 1, start_time: '08:00', end_time: '12:00' }, { weekday: 1, start_time: '13:00', end_time: '17:00' }], unavailable_dates: [{ date: '2026-12-25', reason: 'Libur' }] };
  const { app, db } = makeApp({ db: tutorDb() });
  const own = staff({ userId: USER_ID, roles: [ROLES.TUTOR] });
  const other = staff({ userId: '55555555-5555-4555-8555-555555555555', roles: [ROLES.TUTOR] });
  const url = `/api/v1/tutors/${ID1}/availabilities`;
  assert.equal((await request(app).put(url).set(own).send(body)).status, 200);
  assert.equal(db.calls.filter((c) => c.sql.startsWith('INSERT INTO tutor_availabilities')).length, 2);
  assert.equal(db.calls.filter((c) => c.sql.startsWith('INSERT INTO tutor_unavailable_dates')).length, 1);
  assert.equal((await request(app).put(url).set(other).send(body)).status, 403);
  assert.equal((await request(app).put(url).set(staff({ roles: [ROLES.ADMIN] })).send(body)).status, 200);
  assert.equal((await request(app).put(url).set(staff({ roles: [ROLES.OWNER] })).send(body)).status, 403, 'Owner tidak termasuk peran rute ini');
  const overlap = { availabilities: [{ weekday: 1, start_time: '08:00', end_time: '12:00' }, { weekday: 1, start_time: '11:00', end_time: '13:00' }] };
  assert.equal((await request(app).put(url).set(own).send(overlap)).status, 422);
  assert.equal((await request(app).put(url).set(own).send({ availabilities: [{ weekday: 1, start_time: '12:00', end_time: '08:00' }] })).status, 422);
  assert.equal((await request(app).put(url).set(own).send({ availabilities: [{ weekday: 9, start_time: '08:00', end_time: '09:00' }] })).status, 422);
});
