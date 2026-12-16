'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const ExcelJS = require('exceljs');
const { makeApp, makeDb, makeInternal, staff, ID1, ID2, ROLES } = require('./helpers');

const HEADER = ['nama_keluarga', 'telepon', 'email', 'nama_siswa', 'jenjang', 'kelas', 'sekolah', 'tanggal_lahir', 'jenis_kelamin', 'sisa_kuota'];

async function xlsx(rows, header = HEADER) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Data');
  ws.addRow(header);
  for (const r of rows) ws.addRow(r);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function memoryStorage() {
  const files = new Map();
  return { files, put: async (k, b) => { files.set(k, b); }, get: async (k) => files.get(k) };
}

/** db tiruan: jenjang SD, nomor 628111 sudah terdaftar; job disimpan di memori agar konfirmasi dapat membacanya. */
function importDb({ takenPhones = ['6281110001'], job = null, claim = true } = {}) {
  return makeDb((sql, p) => {
    if (sql.includes('FROM levels')) return [{ id: ID2, code: 'SD', name: 'Sekolah Dasar' }];
    if (sql.includes('SELECT primary_phone FROM families')) return p[1].filter((x) => takenPhones.includes(x)).map((x) => ({ primary_phone: x }));
    if (sql.includes("SET status = 'queued'")) return claim && job ? [job] : [];
    if (sql.includes('FROM import_jobs')) return job ? [job] : [];
    if (sql.includes("status = 'active'") && sql.includes('count(*)')) return [{ n: 0 }];
    return [];
  });
}

const upload = (app, buffer, who = staff({ roles: [ROLES.OWNER] })) => request(app).post('/api/v1/imports').set(who).attach('file', buffer, 'data.xlsx');

test('MDS-22: pratinjau — baris valid dihitung, galat per baris dilaporkan dengan alasannya, berkas tersimpan, job preview dibuat', async () => {
  const storage = memoryStorage();
  const db = importDb();
  const { app } = makeApp({ db, storage });
  const buffer = await xlsx([
    ['Keluarga Budi', '0812-3000-1111', 'b@x.id', 'Ani', 'SD', '4', 'SD 1', '2015-01-01', 'P', 8],
    ['Keluarga Budi', '08123000 1111', '', 'Adi', 'sd', '2', 'SD 1', '', 'L', ''],
    ['Keluarga Sari', '6281110001', '', 'Rani', 'SD', '', '', '', '', ''], // nomor sudah terdaftar
    ['Keluarga Dewi', '081230002222', '', 'Dodi', 'SMA', '', '', '', '', ''], // jenjang tidak dikenal
    ['', '081230003333', '', '', '', '', '', '', '', ''], // nama kosong
    ['Keluarga Eko', '081230004444', 'bukan-email', '', '', '', '', '', '', ''],
    ['Keluarga Fani', '081230005555', '', '', '', '3', '', '', '', ''], // kelas tanpa nama siswa
  ]);
  const res = await upload(app, buffer);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.status, 'preview');
  assert.equal(res.body.total_rows, 7);
  assert.equal(res.body.valid_rows, 2);
  assert.equal(res.body.failed_rows, 5);
  assert.equal(res.body.families_to_create, 1, 'dua baris dengan telepon sama = satu keluarga');
  assert.equal(res.body.students_to_create, 2);
  const byRow = Object.fromEntries(res.body.errors.map((e) => [e.row, e]));
  assert.match(byRow[4].message, /sudah terdaftar/);
  assert.match(byRow[5].message, /Jenjang "SMA"/);
  assert.equal(byRow[6].field, 'nama_keluarga');
  assert.equal(byRow[7].field, 'email');
  assert.equal(byRow[8].field, 'kelas');
  assert.equal(storage.files.size, 1);
  const ins = db.calls.find((c) => c.sql.includes('INSERT INTO import_jobs'));
  assert.ok(ins.params[3].startsWith('imports/11111111-1111-4111-8111-111111111111/'), 'kunci objek per tenant');
  assert.ok(!db.calls.some((c) => c.sql.includes('INSERT INTO families')), 'pratinjau tidak menulis data keluarga');
});

test('MDS-22: validasi berkas — bukan multipart, tanpa berkas, bukan XLSX, kolom wajib hilang, kosong -> 422', async () => {
  const { app } = makeApp({ db: importDb(), storage: memoryStorage() });
  const owner = staff({ roles: [ROLES.OWNER] });
  assert.equal((await request(app).post('/api/v1/imports').set(owner).send({ a: 1 })).status, 422);
  assert.equal((await request(app).post('/api/v1/imports').set(owner).field('type', 'families')).status, 422);
  assert.equal((await upload(app, Buffer.from('bukan xlsx'))).status, 422);
  const noPhone = await upload(app, await xlsx([['X']], ['nama_keluarga']));
  assert.equal(noPhone.status, 422);
  assert.match(JSON.stringify(noPhone.body), /telepon/);
  assert.equal((await upload(app, await xlsx([]))).status, 422);
  assert.equal((await request(app).post('/api/v1/imports').set(owner).field('type', 'tutors').attach('file', await xlsx([['A', '0812999']]), 'a.xlsx')).status, 422);
});

test('MDS-22: lebih dari 5.000 baris data ditolak', async () => {
  const { app } = makeApp({ db: importDb(), storage: memoryStorage() });
  const rows = Array.from({ length: 5001 }, (_, i) => [`K${i}`, `0812${String(i).padStart(7, '0')}`]);
  const res = await upload(app, await xlsx(rows, ['nama_keluarga', 'telepon']));
  assert.equal(res.status, 422);
  assert.match(JSON.stringify(res.body), /5000/);
});

test('MDS-22/23: hak akses — hanya Owner/Admin; tanpa token 401; tentor 403', async () => {
  const { app } = makeApp({ db: importDb(), storage: memoryStorage() });
  const buffer = await xlsx([['A', '081230009999']], ['nama_keluarga', 'telepon']);
  assert.equal((await request(app).post('/api/v1/imports').attach('file', buffer, 'a.xlsx')).status, 401);
  assert.equal((await upload(app, buffer, staff({ roles: [ROLES.TUTOR] }))).status, 403);
  assert.equal((await request(app).post(`/api/v1/imports/${ID1}/confirm`).set(staff({ roles: [ROLES.TUTOR] }))).status, 403);
  assert.equal((await request(app).post('/api/v1/imports/bukan-uuid/confirm').set(staff())).status, 422);
});

test('MDS-23: konfirmasi — 202, keluarga+siswa dibuat per batch, event student.created, sisa kuota ke Billing (idempoten), job done', async () => {
  const storage = memoryStorage();
  const buffer = await xlsx([
    ['Keluarga Budi', '081230001111', '', 'Ani', 'SD', '4', '', '', 'P', 8],
    ['Keluarga Budi', '081230001111', '', 'Adi', 'SD', '2', '', '', 'L', 0],
    ['Keluarga Sari', '6281110001', '', 'Rani', 'SD', '', '', '', '', 5], // sudah terdaftar -> galat
    ['Keluarga Tia', '081230002222', '', '', '', '', '', '', '', ''], // keluarga tanpa siswa
  ]);
  const job = { id: ID1, type: 'families', object_key: 'imports/t/job.xlsx', status: 'queued', total_rows: 4, success_rows: 0, failed_rows: 0, errors: [] };
  storage.files.set(job.object_key, buffer);
  const db = importDb({ job });
  const internal = makeInternal();
  const { app } = makeApp({ db, internal, storage });

  const res = await request(app).post(`/api/v1/imports/${ID1}/confirm`).set(staff());
  assert.equal(res.status, 202);
  assert.ok(!('object_key' in res.body), 'kunci objek tidak bocor');
  await new Promise((r) => setTimeout(r, 100)); // tunggu pekerjaan latar

  const sqls = db.calls.map((c) => c.sql);
  assert.equal(sqls.filter((s) => s.includes('INSERT INTO families')).length, 2);
  assert.equal(sqls.filter((s) => s.includes('INSERT INTO students')).length, 2);
  const events = db.calls.filter((c) => c.sql.startsWith('INSERT INTO outbox_events'));
  assert.equal(events.length, 2);
  assert.ok(events.every((e) => e.params[2] === 'student.created'));
  const fam = db.calls.find((c) => c.sql.includes('INSERT INTO families'));
  assert.match(fam.sql, /wa_opt_in, consent_at/);
  assert.match(fam.sql, /'import', false, NULL/, 'tanpa persetujuan UU PDP -> opt-in WA mati');

  const quota = internal.calls.find((c) => c.path === '/internal/quota/migrations');
  assert.equal(quota.target, 'billing');
  assert.equal(quota.body.import_id, ID1);
  assert.deepEqual(quota.body.items.map((i) => i.remaining_sessions), [8], 'kuota 0 dan baris galat tidak diteruskan');
  assert.equal(quota.opts.idempotencyKey, `import:${ID1}:0`);

  const done = db.calls.filter((c) => c.sql.includes('UPDATE import_jobs SET status = $3')).at(-1);
  assert.equal(done.params[2], 'done');
  assert.equal(done.params[3], 3, 'baris sukses');
  assert.equal(done.params[4], 1, 'baris gagal');
  assert.match(done.params[5], /sudah terdaftar/);
});

test('MDS-23: galat satu keluarga di-rollback ke SAVEPOINT dan tidak menghentikan keluarga lain', async () => {
  const storage = memoryStorage();
  const buffer = await xlsx([
    ['Keluarga A', '081230001111', '', 'Ani', '', '', '', '', '', ''],
    ['Keluarga B', '081230002222', '', 'Budi', '', '', '', '', '', ''],
  ]);
  const job = { id: ID1, type: 'families', object_key: 'k', status: 'queued', total_rows: 2, success_rows: 0, failed_rows: 0, errors: [] };
  storage.files.set('k', buffer);
  const db = makeDb((sql, p) => {
    if (sql.includes('FROM levels')) return [];
    if (sql.includes('SELECT primary_phone FROM families')) return [];
    if (sql.includes("SET status = 'queued'")) return [job];
    if (sql.includes("status = 'active'") && sql.includes('count(*)')) return [{ n: 0 }];
    if (sql.includes('INSERT INTO families') && p[3] === '6281230001111') throw Object.assign(new Error('dup'), { code: '23505' });
    return [];
  });
  const { app } = makeApp({ db, storage });
  assert.equal((await request(app).post(`/api/v1/imports/${ID1}/confirm`).set(staff())).status, 202);
  await new Promise((r) => setTimeout(r, 100));
  const sqls = db.calls.map((c) => c.sql);
  assert.ok(sqls.includes('ROLLBACK TO SAVEPOINT import_row'));
  assert.equal(sqls.filter((s) => s.includes('INSERT INTO students')).length, 1, 'keluarga B tetap tersimpan');
  const done = db.calls.filter((c) => c.sql.includes('UPDATE import_jobs SET status = $3')).at(-1);
  assert.equal(done.params[2], 'done');
  assert.equal(done.params[3], 1);
});

test('MDS-23: batas siswa aktif paket -> keluarga yang melebihi batas gagal dengan alasan; Billing gagal -> dicatat, impor tetap done', async () => {
  const storage = memoryStorage();
  const buffer = await xlsx([
    ['Keluarga A', '081230001111', '', 'Ani', '', '', '', '', '', 3],
    ['Keluarga B', '081230002222', '', 'Budi', '', '', '', '', '', 4],
  ]);
  const job = { id: ID1, type: 'families', object_key: 'k', status: 'queued', total_rows: 2, success_rows: 0, failed_rows: 0, errors: [] };
  storage.files.set('k', buffer);
  const db = importDb({ job, takenPhones: [] });
  const internal = makeInternal({
    limits: { max_branches: null, max_active_tutors: null, max_active_students: 1 },
    handlers: { 'POST /internal/quota/migrations': async () => { throw new Error('billing mati'); } },
  });
  const { app } = makeApp({ db, internal, storage });
  await request(app).post(`/api/v1/imports/${ID1}/confirm`).set(staff());
  await new Promise((r) => setTimeout(r, 100));
  const done = db.calls.filter((c) => c.sql.includes('UPDATE import_jobs SET status = $3')).at(-1);
  assert.equal(done.params[2], 'done');
  assert.equal(done.params[3], 1);
  assert.match(done.params[5], /max_active_students/);
  assert.match(done.params[5], /belum diteruskan ke Billing/);
});

test('MDS-23: konfirmasi ganda / job tidak ada -> 409 / 404; berkas rusak -> job failed', async () => {
  const job = { id: ID1, type: 'families', object_key: 'k', status: 'done' };
  const twice = makeApp({ db: importDb({ job, claim: false }), storage: memoryStorage() });
  const r1 = await request(twice.app).post(`/api/v1/imports/${ID1}/confirm`).set(staff());
  assert.equal(r1.status, 409);
  const none = makeApp({ db: importDb({ job: null }), storage: memoryStorage() });
  assert.equal((await request(none.app).post(`/api/v1/imports/${ID1}/confirm`).set(staff())).status, 404);

  const storage = memoryStorage();
  storage.files.set('k', Buffer.from('rusak'));
  const db = importDb({ job: { ...job, status: 'queued' } });
  const { app } = makeApp({ db, storage });
  assert.equal((await request(app).post(`/api/v1/imports/${ID1}/confirm`).set(staff())).status, 202);
  await new Promise((r) => setTimeout(r, 100));
  const failed = db.calls.filter((c) => c.sql.includes('UPDATE import_jobs SET status = $3')).at(-1);
  assert.equal(failed.params[2], 'failed');
});
