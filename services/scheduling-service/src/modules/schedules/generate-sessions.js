'use strict';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 10000;

function parseDate(value) {
  const date = value instanceof Date ? value.toISOString().slice(0, 10) : value;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new TypeError('startDate harus berupa tanggal YYYY-MM-DD.');
  }
  const [year, month, day] = date.split('-').map(Number);
  const valueUtc = Date.UTC(year, month - 1, day);
  const check = new Date(valueUtc);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new TypeError('startDate bukan tanggal kalender yang valid.');
  }
  return { text: date, utc: valueUtc };
}

function parseTime(value, label) {
  if (typeof value !== 'string') throw new TypeError(`${label} harus berupa waktu HH:mm atau HH:mm:ss.`);
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) throw new TypeError(`${label} harus berupa waktu HH:mm atau HH:mm:ss.`);
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const second = Number(match[3] || 0);
  if (hour > 23 || minute > 59 || second > 59) throw new TypeError(`${label} tidak valid.`);
  return { hour, minute, second, seconds: hour * 3600 + minute * 60 + second };
}

function localParts(epochMs, formatter) {
  const parts = Object.fromEntries(formatter.formatToParts(new Date(epochMs))
    .filter((part) => part.type !== 'literal').map((part) => [part.type, Number(part.value)]));
  return { year: parts.year, month: parts.month, day: parts.day, hour: parts.hour, minute: parts.minute, second: parts.second };
}

function zonedDateTimeToUtc(date, time, timezone, formatter) {
  const [year, month, day] = date.split('-').map(Number);
  const wallTime = Date.UTC(year, month - 1, day, time.hour, time.minute, time.second);
  const offsets = new Set();
  for (let hours = -36; hours <= 36; hours += 6) {
    const sample = wallTime + hours * 60 * 60 * 1000;
    const local = localParts(sample, formatter);
    const localAsUtc = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second);
    offsets.add(localAsUtc - sample);
  }
  const candidates = [...offsets]
    .map((offset) => wallTime - offset)
    .filter((instant) => {
      const local = localParts(instant, formatter);
      return local.year === year && local.month === month && local.day === day
        && local.hour === time.hour && local.minute === time.minute && local.second === time.second;
    })
    .sort((a, b) => a - b);
  if (candidates.length === 0) {
    throw new RangeError(`Waktu lokal ${date} ${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')} tidak ada di zona ${timezone}.`);
  }
  // Waktu lokal ambigu saat DST memilih kejadian pertama agar hasil deterministik.
  return new Date(candidates[0]);
}

/**
 * Membentuk sesi dari pola mingguan pada tanggal kalender lokal.
 * weekday mengikuti Date.getUTCDay(): Minggu=0 sampai Sabtu=6.
 * Holidays berisi tanggal YYYY-MM-DD lokal yang dilewati.
 */
function generateSessions(patterns, startDate, count, timezone, holidays = []) {
  if (!Array.isArray(patterns)) throw new TypeError('pattern harus berupa array.');
  if (!Number.isSafeInteger(count) || count < 0 || count > MAX_SESSIONS) {
    throw new RangeError(`count harus bilangan bulat antara 0 dan ${MAX_SESSIONS}.`);
  }
  if (typeof timezone !== 'string' || !timezone) throw new TypeError('timezone wajib berupa zona waktu IANA.');
  if (!Array.isArray(holidays) || holidays.some((holiday) => typeof holiday !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(holiday))) {
    throw new TypeError('holidays harus berupa array tanggal YYYY-MM-DD.');
  }
  const start = parseDate(startDate);
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const patternsByWeekday = new Map();
  for (const [index, pattern] of patterns.entries()) {
    if (!pattern || !Number.isInteger(pattern.weekday) || pattern.weekday < 0 || pattern.weekday > 6) {
      throw new TypeError(`weekday pola ke-${index + 1} harus antara 0 dan 6.`);
    }
    const startTime = parseTime(pattern.start_time, `start_time pola ke-${index + 1}`);
    const endTime = parseTime(pattern.end_time, `end_time pola ke-${index + 1}`);
    if (endTime.seconds <= startTime.seconds) throw new RangeError('end_time harus setelah start_time dalam hari yang sama.');
    if (!patternsByWeekday.has(pattern.weekday)) patternsByWeekday.set(pattern.weekday, []);
    patternsByWeekday.get(pattern.weekday).push({ pattern, startTime, endTime, index });
  }
  for (const dayPatterns of patternsByWeekday.values()) dayPatterns.sort((a, b) => a.startTime.seconds - b.startTime.seconds);

  const holidaySet = new Set(holidays);
  const sessions = [];
  for (let offset = 0; sessions.length < count && offset < MAX_SESSIONS * 7; offset += 1) {
    const calendarDay = new Date(start.utc + offset * DAY_MS);
    const weekday = calendarDay.getUTCDay();
    const date = calendarDay.toISOString().slice(0, 10);
    if (date < start.text || holidaySet.has(date)) continue;
    for (const item of patternsByWeekday.get(weekday) || []) {
      const startsAt = zonedDateTimeToUtc(date, item.startTime, timezone, formatter);
      const endsAt = zonedDateTimeToUtc(date, item.endTime, timezone, formatter);
      if (endsAt <= startsAt) throw new RangeError('Durasi sesi harus lebih dari nol setelah konversi zona waktu.');
      sessions.push({
        local_date: date,
        weekday,
        pattern_index: item.index,
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
      });
      if (sessions.length === count) break;
    }
  }
  if (sessions.length !== count) throw new RangeError('Tidak cukup sesi yang dapat dibangkitkan dari pola yang diberikan.');
  return sessions;
}

module.exports = { generateSessions };
