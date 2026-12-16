'use strict';

const { errors } = require('@arkela/common');
const repo = require('./internal.repository');
const { generateSessions } = require('../schedules/generate-sessions');

const DEFAULT_TIMEZONE = 'Asia/Jakarta';
const TRAVEL_BUFFER_MIN = 30;
const SESSION_COUNT_KEYS = [
  'session_count', 'scheduled_count', 'on_hold_count', 'ongoing_count', 'done_count',
  'reported_count', 'disputed_count', 'cancelled_count', 'no_show_count',
];

function requireTenant(tenantId) {
  if (!tenantId) throw errors.badRequest('Konteks tenant tidak ditemukan.');
}

async function getSessionForAttendance(deps, { tenantId, id }) {
  requireTenant(tenantId);
  return deps.db.withTenant(tenantId, async (client) => {
    const session = await repo.findSessionForAttendance(client, id);
    if (!session) throw errors.notFound('Sesi');
    const studentIds = await repo.listSessionStudents(client, id);
    return { ...session, student_ids: studentIds };
  });
}

function seconds(value) {
  const [hour, minute, second = '0'] = value.split(':');
  return Number(hour) * 3600 + Number(minute) * 60 + Number(second);
}

function addDuration(startTime, durationMin) {
  const totalSeconds = seconds(startTime) + durationMin * 60;
  if (totalSeconds >= 24 * 60 * 60) throw errors.badRequest('Sesi tidak boleh melewati tengah malam.');
  const hour = Math.floor(totalSeconds / 3600);
  const minute = Math.floor((totalSeconds % 3600) / 60);
  const second = totalSeconds % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;
}

function rangesOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

function collectConflicts(proposedSessions, existingSessions, input) {
  const conflicts = [];
  const requested = proposedSessions.map((session) => ({
    ...session,
    startMs: Date.parse(session.starts_at),
    endMs: Date.parse(session.ends_at),
  }));

  for (let i = 0; i < requested.length; i += 1) {
    for (let j = i + 1; j < requested.length; j += 1) {
      const a = requested[i];
      const b = requested[j];
      if (rangesOverlap(a.startMs, a.endMs, b.startMs, b.endMs)) {
        conflicts.push({
          session_id: null, starts_at: b.starts_at, ends_at: b.ends_at,
          conflict_with: { starts_at: a.starts_at, ends_at: a.ends_at },
          reasons: ['pattern_overlap'],
        });
      }
    }
  }

  for (const candidate of requested) {
    for (const existing of existingSessions) {
      const existingStart = new Date(existing.starts_at).getTime();
      const existingEnd = new Date(existing.ends_at).getTime();
      const overlapping = rangesOverlap(candidate.startMs, candidate.endMs, existingStart, existingEnd);
      const reasons = [];
      const existingStudents = existing.student_ids || [];
      const sharedStudent = input.student_ids.some((id) => existingStudents.includes(id));
      if (overlapping && input.room_id && existing.room_id === input.room_id) reasons.push('room_overlap');
      if (overlapping && sharedStudent) reasons.push('student_overlap');
      if (overlapping && input.tutor_id && existing.tutor_id === input.tutor_id) reasons.push('tutor_overlap');

      if (!overlapping && input.tutor_id && existing.tutor_id === input.tutor_id) {
        const gapMin = candidate.endMs <= existingStart
          ? (existingStart - candidate.endMs) / 60000
          : (candidate.startMs - existingEnd) / 60000;
        const sameReferencePoint = input.reference_point && existing.reference_point
          && Number(input.reference_point.lat) === Number(existing.reference_point.lat)
          && Number(input.reference_point.lng) === Number(existing.reference_point.lng);
        const differentLocation = existing.branch_id !== input.branch_id
          || existing.room_id !== (input.room_id || null)
          || (input.reference_point && existing.reference_point && !sameReferencePoint);
        if (differentLocation && gapMin < TRAVEL_BUFFER_MIN) reasons.push('tutor_travel_buffer');
      }

      if (reasons.length > 0) {
        conflicts.push({
          session_id: existing.id,
          starts_at: candidate.starts_at,
          ends_at: candidate.ends_at,
          conflict_with: { starts_at: existing.starts_at, ends_at: existing.ends_at },
          reasons,
        });
      }
    }
  }
  return conflicts;
}

async function checkConflicts(deps, { tenantId, input }) {
  requireTenant(tenantId);
  const timezone = input.timezone || DEFAULT_TIMEZONE;
  const schedule = input.schedule.map((pattern) => {
    const expectedEnd = addDuration(pattern.start_time, input.duration_min);
    if (seconds(pattern.end_time) !== seconds(expectedEnd)) {
      throw errors.validation({ schedule: 'Rentang waktu pola harus sama dengan duration_min.' });
    }
    return { ...pattern, end_time: expectedEnd };
  });
  let proposedSessions;
  try {
    proposedSessions = generateSessions(schedule, input.start_date, input.sessions_count, timezone, input.holidays);
  } catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) throw errors.badRequest(error.message);
    throw error;
  }
  const start = new Date(Math.min(...proposedSessions.map((session) => Date.parse(session.starts_at))) - TRAVEL_BUFFER_MIN * 60000);
  const end = new Date(Math.max(...proposedSessions.map((session) => Date.parse(session.ends_at))) + TRAVEL_BUFFER_MIN * 60000);
  return deps.db.withTenant(tenantId, async (client) => {
    const existingSessions = await repo.listPotentialConflicts(client, {
      start, end, tutorId: input.tutor_id, roomId: input.room_id,
      studentIds: input.student_ids,
    });
    const conflicts = collectConflicts(proposedSessions, existingSessions, input);
    return { ok: conflicts.length === 0, conflicts };
  });
}

async function getSessionStats(deps, { tenantId, filters }) {
  requireTenant(tenantId);
  return deps.db.withTenant(tenantId, async (client) => {
    const items = await repo.getSessionStats(client, filters);
    const totals = Object.fromEntries(SESSION_COUNT_KEYS.map((key) => [key, 0]));
    for (const item of items) {
      for (const key of SESSION_COUNT_KEYS) totals[key] += Number(item[key]);
    }
    return { period: { start_date: filters.start_date || null, end_date: filters.end_date || null }, items, totals };
  });
}

module.exports = { getSessionForAttendance, checkConflicts, getSessionStats, collectConflicts, addDuration };
