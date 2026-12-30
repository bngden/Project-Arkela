'use strict';

const { errors, enqueueEvent, uuidv7 } = require('@arkela/common');
const { EVENTS, assertTransition } = require('@arkela/contracts');
const { generateSessions } = require('./generate-sessions');
const repo = require('./schedules.repository');
const conflictRepo = require('../internal/internal.repository');
const { collectConflicts, addDuration } = require('../internal/internal.service');

const DEFAULT_TIMEZONE = 'Asia/Jakarta';
const TRAVEL_BUFFER_MIN = 30;

/**
 * Logika bisnis modul "schedules" — Scheduling Service.
 * Aturan bisnis & transaksi: gunakan deps.db.withTenant(tenantId, async (client) => ...),
 * panggil repository dengan `client` yang sama, dan enqueueEvent(client, {...}) untuk event.
 * Validasi transisi status dengan assertTransition() dari @arkela/contracts.
 */
function requireTenant(tenantId) {
  if (!tenantId) throw errors.badRequest('Konteks tenant tidak ditemukan.');
}

function assertBranchAccess(branchIds, branchId) {
  if (branchIds !== null && (!Array.isArray(branchIds) || !branchIds.includes(branchId))) {
    throw errors.forbidden('Akses ke cabang kontrak tidak diizinkan.');
  }
}

function assertScheduleDuration(schedule, durationMin) {
  return schedule.map((pattern) => {
    const expectedEnd = addDuration(pattern.start_time, durationMin);
    const toSeconds = (time) => {
      const [hour, minute, second = 0] = time.split(':').map(Number);
      return hour * 3600 + minute * 60 + second;
    };
    if (toSeconds(pattern.end_time) !== toSeconds(expectedEnd)) {
      throw errors.validation({ schedule: 'Durasi pola harus sama dengan durasi sesi kontrak.' });
    }
    return { ...pattern, end_time: expectedEnd };
  });
}

async function confirmSchedule(deps, { tenantId, contractId, input, userId, isTutor, branchIds = null, requestId }) {
  requireTenant(tenantId);
  if (!deps.internal) throw errors.of('SERVICE_UNAVAILABLE', 'Klien internal tidak tersedia.');
  const contract = await deps.internal.get('contract', `/internal/contracts/${contractId}`, { tenantId, requestId });
  if (!contract || contract.id !== contractId) throw errors.notFound('Kontrak');
  if (!contract.tutor_id) throw errors.conflict('Kontrak belum memiliki tentor yang ditetapkan.');
  assertBranchAccess(branchIds, contract.branch_id);
  if (isTutor) {
    const tutor = await deps.internal.get('masterdata', `/internal/tutors/${contract.tutor_id}`, { tenantId, requestId });
    if (!tutor || tutor.user_id !== userId || tutor.status !== 'approved') {
      throw errors.forbidden('Hanya tentor yang ditetapkan pada kontrak yang dapat mengonfirmasi jadwal.');
    }
  }

  const scheduleInput = input.schedule || contract.schedule;
  if (!Array.isArray(scheduleInput) || scheduleInput.length === 0) {
    throw errors.validation({ schedule: 'Pola jadwal wajib tersedia untuk dikonfirmasi.' });
  }
  const durationMin = Number(contract.session_duration_min);
  const quota = Number(contract.quota_total);
  if (!Number.isSafeInteger(durationMin) || durationMin <= 0 || !Number.isSafeInteger(quota) || quota <= 0) {
    throw errors.conflict('Durasi dan kuota kontrak harus valid sebelum sesi dibangkitkan.');
  }
  const schedule = assertScheduleDuration(scheduleInput, durationMin);
  const startDate = input.start_date || contract.start_date;
  const timezone = input.timezone || DEFAULT_TIMEZONE;
  let generated;
  try {
    generated = generateSessions(schedule, startDate, quota, timezone, input.holidays || []);
  } catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) throw errors.badRequest(error.message);
    throw error;
  }

  return deps.db.withTenant(tenantId, async (client) => {
    const snapshot = await repo.lockContractSnapshot(client, contractId);
    if (!snapshot) throw errors.notFound('Snapshot kontrak');
    const existingSessions = await repo.listContractSessions(client, contractId);
    if (snapshot.status === 'active' && existingSessions.length) {
      return { contract_id: contractId, status: 'active', sessions: existingSessions, idempotent: true };
    }
    if (existingSessions.length) throw errors.conflict('Kontrak sudah memiliki sesi; jadwal tidak dapat dibangkitkan ulang.');
    if (!['open', 'tentative', 'active'].includes(contract.status)) {
      throw errors.invalidTransition({ entity: 'contract', status: contract.status, required_status: 'tentative' });
    }
    if (contract.status !== 'active') assertTransition('contract', contract.status, 'active');

    const from = new Date(Math.min(...generated.map((session) => Date.parse(session.starts_at))) - TRAVEL_BUFFER_MIN * 60000);
    const to = new Date(Math.max(...generated.map((session) => Date.parse(session.ends_at))) + TRAVEL_BUFFER_MIN * 60000);
    const currentSessions = await conflictRepo.listPotentialConflicts(client, {
      start: from, end: to, tutorId: contract.tutor_id, roomId: contract.room_id,
      studentIds: contract.student_ids || [],
    });
    const conflicts = collectConflicts(generated, currentSessions, {
      branch_id: contract.branch_id, room_id: contract.room_id, tutor_id: contract.tutor_id,
      student_ids: contract.student_ids || [], reference_point: contract.reference_point || null,
    });
    if (conflicts.length) throw errors.scheduleConflict({ conflicts });

    const patternRows = [];
    for (const [index, pattern] of schedule.entries()) {
      patternRows[index] = await repo.insertSchedulePattern(client, {
        id: uuidv7(), tenant_id: tenantId, contract_id: contractId,
        weekday: pattern.weekday, start_time: pattern.start_time, end_time: pattern.end_time,
        valid_from: startDate,
      });
    }
    const sessions = [];
    for (const session of generated) {
      const created = await repo.insertSession(client, {
        id: uuidv7(), tenant_id: tenantId, branch_id: contract.branch_id, contract_id: contractId,
        schedule_pattern_id: patternRows[session.pattern_index].id, tutor_id: contract.tutor_id,
        room_id: contract.room_id || null, mode: contract.mode,
        starts_at: session.starts_at, ends_at: session.ends_at,
        reference_point: contract.reference_point || null, meeting_url: contract.meeting_url || null,
      });
      await repo.insertSessionStudents(client, tenantId, created.id, contract.student_ids || []);
      sessions.push(created);
    }
    await repo.updateSnapshotAsActive(client, contractId, contract.tutor_id);
    await enqueueEvent(client, {
      producer: 'scheduling', type: EVENTS.SCHEDULE_CONFIRMED, tenantId, requestId,
      data: {
        contract_id: contractId, tutor_id: contract.tutor_id,
        first_session_at: new Date(sessions[0].starts_at).toISOString(), sessions_generated: sessions.length,
      },
    });
    await enqueueEvent(client, {
      producer: 'scheduling', type: EVENTS.SESSION_GENERATED, tenantId, requestId,
      data: { contract_id: contractId, session_ids: sessions.map((session) => session.id) },
    });
    return { contract_id: contractId, status: 'active', sessions };
  });
}

module.exports = { confirmSchedule, assertScheduleDuration };
