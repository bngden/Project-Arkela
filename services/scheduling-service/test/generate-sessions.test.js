'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { generateSessions } = require('../src/modules/schedules/generate-sessions');

test('membangkitkan kuota 8 dari dua pola mingguan dan melewati hari libur', () => {
  const sessions = generateSessions([
    { weekday: 3, start_time: '16:00', end_time: '17:30' },
    { weekday: 5, start_time: '16:00', end_time: '17:30' },
  ], '2026-01-05', 8, 'Asia/Jakarta', ['2026-01-07']);

  assert.equal(sessions.length, 8);
  assert.equal(sessions.some((session) => session.local_date === '2026-01-07'), false);
  assert.deepEqual(sessions.map((session) => session.local_date), [
    '2026-01-09', '2026-01-14', '2026-01-16', '2026-01-21',
    '2026-01-23', '2026-01-28', '2026-01-30', '2026-02-04',
  ]);
  assert.equal(sessions[0].starts_at, '2026-01-09T09:00:00.000Z');
  assert.equal(sessions[0].ends_at, '2026-01-09T10:30:00.000Z');
});

test('mengonversi waktu lokal dengan offset zona waktu dan mempertahankan hari kalender lokal', () => {
  const [session] = generateSessions([
    { weekday: 1, start_time: '09:15', end_time: '10:00' },
  ], '2026-01-05', 1, 'Asia/Makassar');

  assert.equal(session.local_date, '2026-01-05');
  assert.equal(session.starts_at, '2026-01-05T01:15:00.000Z');
});

test('melewati tanggal libur dan menolak pola/tanggal/zona waktu yang tidak valid', () => {
  const [afterHoliday] = generateSessions([{ weekday: 1, start_time: '09:00', end_time: '10:00' }],
    '2026-01-05', 1, 'Asia/Jakarta', ['2026-01-05']);
  assert.equal(afterHoliday.local_date, '2026-01-12');
  assert.throws(() => generateSessions([{ weekday: 1, start_time: '09:00', end_time: '10:00' }],
    '2026-02-30', 1, 'Asia/Jakarta'), /tanggal kalender/);
  assert.throws(() => generateSessions([{ weekday: 1, start_time: '09:00', end_time: '10:00' }],
    '2026-01-05', 1, 'Unknown/Zone'), /time zone|Invalid/);
});

test('menolak waktu lokal yang tidak pernah terjadi saat perubahan DST', () => {
  assert.throws(() => generateSessions([{ weekday: 0, start_time: '02:30', end_time: '03:30' }],
    '2026-03-08', 1, 'America/New_York'), /tidak ada di zona/);
});
