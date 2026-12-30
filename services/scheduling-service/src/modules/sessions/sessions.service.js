'use strict';

const { errors, enqueueEvent, uuidv7 } = require('@arkela/common');
const { EVENTS, ROLES, assertTransition } = require('@arkela/contracts');
const repo = require('./sessions.repository');
const conflictService = require('../internal/internal.service');

const DEFAULT_TIMEZONE = 'Asia/Jakarta';
const TRAVEL_BUFFER_MS = 30 * 60 * 1000;
const REQUEST_CUTOFF_MS = 2 * 60 * 60 * 1000;

/**
 * Logika bisnis modul "sessions" — Scheduling Service.
 * Aturan bisnis & transaksi: gunakan deps.db.withTenant(tenantId, async (client) => ...),
 * panggil repository dengan `client` yang sama, dan enqueueEvent(client, {...}) untuk event.
 * Validasi transisi status dengan assertTransition() dari @arkela/contracts.
 */
function requireTenant(tenantId) {
  if (!tenantId) throw errors.badRequest('Konteks tenant tidak ditemukan.');
}

function assertBranchAccess(branchIds, branchId) {
  if (branchIds !== null && (!Array.isArray(branchIds) || !branchIds.includes(branchId))) {
    throw errors.forbidden('Akses ke sesi pada cabang ini tidak diizinkan.');
  }
}

function encodeCursor(row) {
  return Buffer.from(JSON.stringify({ starts_at: row.starts_at, id: row.id })).toString('base64url');
}

function decodeCursor(cursor) {
  if (!cursor) return {};
  try {
    const value = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (!value || typeof value.starts_at !== 'string' || !Number.isFinite(Date.parse(value.starts_at))
        || typeof value.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.id)) {
      throw new Error('invalid cursor');
    }
    return { cursorStartsAt: value.starts_at, cursorId: value.id };
  } catch {
    throw errors.validation({ cursor: 'Cursor sesi tidak valid.' });
  }
}

function localDateNow(timezone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date()).filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

async function listCalendarSessions(deps, { tenantId, filters, branchIds: scopedBranchIds, actor, requestId }) {
  requireTenant(tenantId);
  // Orang tua dan siswa hanya melihat sesi miliknya; cabang tidak relevan bagi mereka.
  const own = {};
  let branchIds = scopedBranchIds;
  const roles = actor?.roles || [];
  if (actor && !roles.includes(ROLES.OWNER) && !roles.includes(ROLES.ADMIN)) {
    if (roles.includes(ROLES.PARENT)) own.family_ids = await resolveFamilyIds(deps, actor.userId, tenantId, requestId);
    else own.student_ids = await resolveStudentIds(deps, actor.userId, tenantId, requestId);
    branchIds = null;
  }
  const cursor = decodeCursor(filters.cursor);
  if (filters.branch_id && branchIds !== null && !branchIds.includes(filters.branch_id)) {
    throw errors.forbidden('Akses ke cabang sesi tidak diizinkan.');
  }
  return deps.db.withTenant(tenantId, async (client) => {
    const rows = await repo.listSessions(client, {
      ...filters, ...own, branch_ids: branchIds, ...cursor, limit: filters.limit + 1,
    });
    const hasMore = rows.length > filters.limit;
    const items = rows.slice(0, filters.limit);
    return { items, next_cursor: hasMore && items.length ? encodeCursor(items[items.length - 1]) : null };
  });
}

async function resolveTutorId(deps, userId, tenantId, requestId) {
  if (!deps.internal) throw errors.of('SERVICE_UNAVAILABLE', 'Klien Master Data tidak tersedia.');
  const result = await deps.internal.get('masterdata', `/internal/tutors/by-user/${userId}`, { tenantId, requestId });
  const tutorId = result && (result.tutor_id || result.id);
  if (!tutorId || (result.user_id && result.user_id !== userId)) throw errors.forbidden('Profil tentor untuk akun ini tidak ditemukan.');
  return tutorId;
}

async function resolveFamilyIds(deps, userId, tenantId, requestId) {
  if (!deps.internal) throw errors.of('SERVICE_UNAVAILABLE', 'Klien Master Data tidak tersedia.');
  const result = await deps.internal.get('masterdata', `/internal/families/by-parent-user/${userId}`, { tenantId, requestId });
  const ids = Array.isArray(result) ? result.map((item) => typeof item === 'string' ? item : item.id || item.family_id)
    : result && (result.family_ids || (result.family_id ? [result.family_id] : result.id ? [result.id] : []));
  if (!Array.isArray(ids) || ids.length === 0) throw errors.forbidden('Akun orang tua tidak terhubung ke keluarga sesi.');
  return ids;
}

async function resolveStudentIds(deps, userId, tenantId, requestId) {
  if (!deps.internal) throw errors.of('SERVICE_UNAVAILABLE', 'Klien Master Data tidak tersedia.');
  const result = await deps.internal.get('masterdata', `/internal/students/by-user/${userId}`, { tenantId, requestId });
  const ids = Array.isArray(result) ? result.map((item) => typeof item === 'string' ? item : item.id || item.student_id)
    : result && (result.student_ids || (result.student_id ? [result.student_id] : result.id ? [result.id] : []));
  if (!Array.isArray(ids) || ids.length === 0) throw errors.forbidden('Akun siswa tidak terhubung ke sesi.');
  return ids;
}

async function getSessionDetail(deps, { tenantId, sessionId, actor, branchIds, requestId }) {
  requireTenant(tenantId);
  const detail = await deps.db.withTenant(tenantId, async (client) => {
    const session = await repo.findSession(client, sessionId);
    if (!session) throw errors.notFound('Sesi');
    const statusHistory = await repo.listStatusHistory(client, sessionId);
    return { ...session, status_history: statusHistory };
  });
  if (actor.roles.includes(ROLES.OWNER) || actor.roles.includes(ROLES.ADMIN)) {
    assertBranchAccess(branchIds, detail.branch_id);
    return detail;
  }
  if (actor.roles.includes(ROLES.TUTOR)) {
    const tutorId = await resolveTutorId(deps, actor.userId, tenantId, requestId);
    if (tutorId !== detail.tutor_id) throw errors.forbidden('Sesi ini bukan milik tentor yang sedang login.');
    return detail;
  }
  if (actor.roles.includes(ROLES.PARENT)) {
    const familyIds = await resolveFamilyIds(deps, actor.userId, tenantId, requestId);
    if (!familyIds.includes(detail.family_id)) throw errors.forbidden('Sesi ini tidak terkait dengan keluarga akun.');
    return detail;
  }
  if (actor.roles.includes(ROLES.STUDENT)) {
    const studentIds = await resolveStudentIds(deps, actor.userId, tenantId, requestId);
    if (!detail.student_ids.some((id) => studentIds.includes(id))) throw errors.forbidden('Sesi ini bukan milik siswa yang sedang login.');
    return detail;
  }
  throw errors.forbidden('Akses ke sesi tidak diizinkan.');
}

async function listTutorSessions(deps, { tenantId, userId, filters, requestId }) {
  requireTenant(tenantId);
  const tutorId = await resolveTutorId(deps, userId, tenantId, requestId);
  const timezone = filters.timezone || DEFAULT_TIMEZONE;
  const query = { ...filters, timezone, date: filters.date || ((!filters.from && !filters.to) ? localDateNow(timezone) : undefined), tutor_id: tutorId };
  const cursor = decodeCursor(query.cursor);
  return deps.db.withTenant(tenantId, async (client) => {
    const rows = await repo.listSessions(client, { ...query, ...cursor, branch_ids: null, limit: query.limit + 1 });
    const hasMore = rows.length > query.limit;
    const items = rows.slice(0, query.limit);
    return { items, next_cursor: hasMore && items.length ? encodeCursor(items[items.length - 1]) : null };
  });
}

function conflictInput(session, tutorId = session.tutor_id) {
  return {
    branch_id: session.branch_id, room_id: session.room_id, tutor_id: tutorId,
    student_ids: session.student_ids || [], reference_point: session.reference_point || null,
  };
}

async function ensureNoConflicts(client, session, proposed, tutorId = session.tutor_id) {
  const start = new Date(Date.parse(proposed.starts_at) - TRAVEL_BUFFER_MS);
  const end = new Date(Date.parse(proposed.ends_at) + TRAVEL_BUFFER_MS);
  const candidates = (await repo.listPotentialConflicts(client, {
    start, end, tutor_id: tutorId, room_id: session.room_id, student_ids: session.student_ids || [],
  })).filter((existing) => existing.id !== session.id);
  const conflicts = conflictService.collectConflicts([proposed], candidates, conflictInput(session, tutorId));
  if (conflicts.length) throw errors.scheduleConflict({ conflicts });
}

async function insertReplacement(client, session, { startsAt, endsAt, tutorId, changedBy, reason, isSubstitution = false, requestId }) {
  assertTransition('session', session.status, 'rescheduled');
  if (startsAt <= new Date() || endsAt <= startsAt) throw errors.badRequest('Jadwal pengganti harus valid dan berada di masa mendatang.');
  const proposed = { starts_at: startsAt.toISOString(), ends_at: endsAt.toISOString() };
  await ensureNoConflicts(client, session, proposed, tutorId);
  await repo.updateSessionStatus(client, session.id, 'rescheduled', null);
  await repo.insertStatusHistory(client, {
    id: uuidv7(), tenant_id: session.tenant_id, session_id: session.id,
    from_status: session.status, to_status: 'rescheduled', reason, changed_by: changedBy,
  });
  const replacement = await repo.insertReplacementSession(client, {
    id: uuidv7(), tenant_id: session.tenant_id, branch_id: session.branch_id,
    contract_id: session.contract_id, schedule_pattern_id: session.schedule_pattern_id,
    tutor_id: tutorId, room_id: session.room_id, mode: session.mode,
    starts_at: startsAt.toISOString(), ends_at: endsAt.toISOString(),
    reference_point: session.reference_point, meeting_url: session.meeting_url,
    is_substitution: isSubstitution, rescheduled_from_id: session.id,
  });
  const studentIds = session.student_ids || await repo.getSessionStudentIds(client, session.id);
  await repo.insertSessionStudents(client, session.tenant_id, replacement.id, studentIds);
  await repo.insertStatusHistory(client, {
    id: uuidv7(), tenant_id: session.tenant_id, session_id: replacement.id,
    from_status: null, to_status: 'scheduled', reason: `Pengganti sesi ${session.id}.`, changed_by: changedBy,
  });
  await enqueueEvent(client, {
    producer: 'scheduling', type: EVENTS.SESSION_RESCHEDULED, tenantId: session.tenant_id, requestId,
    data: {
      old_session_id: session.id, new_session_id: replacement.id, contract_id: session.contract_id,
      new_starts_at: new Date(replacement.starts_at).toISOString(), new_tutor_id: tutorId,
    },
  });
  return replacement;
}

async function rescheduleSession(deps, { tenantId, sessionId, input, changedBy, branchIds, requestId }) {
  requireTenant(tenantId);
  return deps.db.withTenant(tenantId, async (client) => {
    const session = await repo.findSession(client, sessionId, { forUpdate: true });
    if (!session) throw errors.notFound('Sesi');
    assertBranchAccess(branchIds, session.branch_id);
    if (session.status !== 'scheduled') assertTransition('session', session.status, 'rescheduled');
    const startsAt = new Date(input.proposed_starts_at);
    const duration = Date.parse(session.ends_at) - Date.parse(session.starts_at);
    const endsAt = new Date(startsAt.getTime() + duration);
    if (!Number.isFinite(startsAt.getTime()) || startsAt <= new Date() || duration <= 0 || startsAt.getTime() === Date.parse(session.starts_at)) {
      throw errors.badRequest('Waktu baru harus valid, mendatang, dan berbeda dari waktu sesi saat ini.');
    }
    return insertReplacement(client, session, { startsAt, endsAt, tutorId: session.tutor_id, changedBy, reason: input.reason, requestId });
  });
}

async function getApprovedTutor(deps, tutorId, tenantId, requestId) {
  const profile = await deps.internal.get('masterdata', `/internal/tutors/${tutorId}`, { tenantId, requestId });
  if (!profile || profile.id !== tutorId || profile.status !== 'approved') throw errors.forbidden('Tentor pengganti tidak aktif atau tidak dapat diverifikasi.');
  return profile;
}

async function assertTutorEligibility(deps, contractId, tutorId, tenantId, requestId) {
  const contract = await deps.internal.get('contract', `/internal/contracts/${contractId}`, { tenantId, requestId });
  if (!contract) throw errors.of('SERVICE_UNAVAILABLE', 'Detail kontrak tidak tersedia untuk verifikasi tentor.');
  const query = new URLSearchParams();
  query.set('subject_ids', (Array.isArray(contract.subject_ids) ? contract.subject_ids : []).join(','));
  if (contract.level_id) query.set('level_id', contract.level_id);
  if (contract.gender_requirement && contract.gender_requirement !== 'any') query.set('gender', contract.gender_requirement);
  if (contract.district) query.set('district', contract.district);
  const response = await deps.internal.get('masterdata', `/internal/tutors/eligible?${query.toString()}`, { tenantId, requestId });
  const records = Array.isArray(response) ? response : (response && (response.items || response.tutors)) || [];
  if (!records.some((record) => (typeof record === 'string' ? record : record.id || record.tutor_id) === tutorId)) {
    throw errors.forbidden('Tentor pengganti tidak memenuhi syarat kontrak.');
  }
}

async function substituteSession(deps, { tenantId, sessionId, input, changedBy, branchIds, requestId }) {
  requireTenant(tenantId);
  const current = await deps.db.withTenant(tenantId, (client) => repo.findSession(client, sessionId));
  if (!current) throw errors.notFound('Sesi');
  assertBranchAccess(branchIds, current.branch_id);
  if (current.status !== 'scheduled') assertTransition('session', current.status, 'rescheduled');
  if (current.tutor_id === input.tutor_id) throw errors.badRequest('Tentor pengganti harus berbeda dari tentor sesi.');
  await getApprovedTutor(deps, input.tutor_id, tenantId, requestId);
  await assertTutorEligibility(deps, current.contract_id, input.tutor_id, tenantId, requestId);
  return deps.db.withTenant(tenantId, async (client) => {
    const session = await repo.findSession(client, sessionId, { forUpdate: true });
    if (!session) throw errors.notFound('Sesi');
    assertBranchAccess(branchIds, session.branch_id);
    const startsAt = new Date(session.starts_at);
    const endsAt = new Date(session.ends_at);
    const replacement = await insertReplacement(client, session, {
      startsAt, endsAt, tutorId: input.tutor_id, changedBy,
      reason: input.reason || `Substitusi tentor ${session.tutor_id} ke ${input.tutor_id}.`,
      isSubstitution: true, requestId,
    });
    return replacement;
  });
}

async function cancelSessionInTransaction(client, session, { reason, changedBy, cancelledBy, requestId }) {
  assertTransition('session', session.status, 'cancelled');
  const cancelled = await repo.updateSessionStatus(client, session.id, 'cancelled', reason);
  await repo.insertStatusHistory(client, {
    id: uuidv7(), tenant_id: session.tenant_id, session_id: session.id,
    from_status: session.status, to_status: 'cancelled', reason, changed_by: changedBy,
  });
  await enqueueEvent(client, {
    producer: 'scheduling', type: EVENTS.SESSION_CANCELLED, tenantId: session.tenant_id, requestId,
    data: { session_id: session.id, contract_id: session.contract_id, cancelled_by: cancelledBy, reason },
  });
  return cancelled;
}

async function cancelSession(deps, { tenantId, sessionId, reason, changedBy, branchIds, requestId }) {
  requireTenant(tenantId);
  return deps.db.withTenant(tenantId, async (client) => {
    const session = await repo.findSession(client, sessionId, { forUpdate: true });
    if (!session) throw errors.notFound('Sesi');
    assertBranchAccess(branchIds, session.branch_id);
    return cancelSessionInTransaction(client, session, { reason, changedBy, cancelledBy: 'admin', requestId });
  });
}

async function assertRequesterOwnsSession(deps, { tenantId, requestId, userId, role, session }) {
  if (role === ROLES.TUTOR) {
    const tutorId = await resolveTutorId(deps, userId, tenantId, requestId);
    if (tutorId !== session.tutor_id) throw errors.forbidden('Sesi ini bukan milik tentor yang mengajukan.');
    return 'tutor';
  }
  const familyIds = await resolveFamilyIds(deps, userId, tenantId, requestId);
  if (!familyIds.includes(session.family_id)) throw errors.forbidden('Sesi ini tidak terkait dengan keluarga yang mengajukan.');
  return 'parent';
}

async function createRescheduleRequest(deps, { tenantId, input, userId, role, requestId }) {
  requireTenant(tenantId);
  const session = await deps.db.withTenant(tenantId, (client) => repo.findSession(client, input.session_id));
  if (!session) throw errors.notFound('Sesi');
  const requesterRole = await assertRequesterOwnsSession(deps, { tenantId, requestId, userId, role, session });
  if (session.status !== 'scheduled') throw errors.invalidTransition({ entity: 'session', status: session.status, required_status: 'scheduled' });
  const cutoffAt = Date.parse(session.starts_at) - REQUEST_CUTOFF_MS;
  if (Date.now() >= cutoffAt) throw errors.badRequest('Permintaan perubahan sesi harus diajukan minimal 2 jam sebelum sesi.');
  if (input.proposed_starts_at) {
    const proposed = Date.parse(input.proposed_starts_at);
    if (proposed <= Date.now() || proposed === Date.parse(session.starts_at)) throw errors.badRequest('Waktu usulan harus mendatang dan berbeda dari jadwal saat ini.');
  }
  return deps.db.withTenant(tenantId, async (client) => {
    const current = await repo.findSession(client, input.session_id, { forUpdate: true });
    if (!current || current.status !== 'scheduled') throw errors.invalidTransition({ entity: 'session', status: current && current.status, required_status: 'scheduled' });
    const existing = await repo.findPendingRequest(client, current.id, userId);
    if (existing) throw errors.conflict('Masih ada permintaan perubahan sesi yang menunggu keputusan.');
    return repo.insertRescheduleRequest(client, {
      id: uuidv7(), tenant_id: tenantId, session_id: current.id, requested_by: userId,
      requester_role: requesterRole, type: input.type, proposed_starts_at: input.proposed_starts_at, reason: input.reason,
    });
  });
}

async function decideRescheduleRequest(deps, { tenantId, id, decision, reason, substituteTutorId, decidedBy, branchIds, requestId }) {
  requireTenant(tenantId);
  const initial = await deps.db.withTenant(tenantId, (client) => repo.findRescheduleRequest(client, id));
  if (!initial) throw errors.notFound('Permintaan perubahan sesi');
  const initialSession = await deps.db.withTenant(tenantId, (client) => repo.findSession(client, initial.session_id));
  if (!initialSession) throw errors.notFound('Sesi');
  assertBranchAccess(branchIds, initialSession.branch_id);
  if (decision === 'approved' && initial.type === 'substitute') {
    if (!substituteTutorId) throw errors.validation({ substitute_tutor_id: 'Tentor pengganti wajib untuk menyetujui substitusi.' });
    await getApprovedTutor(deps, substituteTutorId, tenantId, requestId);
    await assertTutorEligibility(deps, initialSession.contract_id, substituteTutorId, tenantId, requestId);
  }
  return deps.db.withTenant(tenantId, async (client) => {
    const request = await repo.findRescheduleRequest(client, id, { forUpdate: true });
    if (!request) throw errors.notFound('Permintaan perubahan sesi');
    if (request.status !== 'pending') throw errors.invalidTransition({ entity: 'reschedule_request', status: request.status, required_status: 'pending' });
    const session = await repo.findSession(client, request.session_id, { forUpdate: true });
    if (!session) throw errors.notFound('Sesi');
    assertBranchAccess(branchIds, session.branch_id);
    let result = null;
    if (decision === 'approved') {
      if (request.type === 'reschedule') {
        const startsAt = new Date(request.proposed_starts_at);
        const duration = Date.parse(session.ends_at) - Date.parse(session.starts_at);
        result = await insertReplacement(client, session, {
          startsAt, endsAt: new Date(startsAt.getTime() + duration), tutorId: session.tutor_id,
          changedBy: decidedBy, reason: request.reason, requestId,
        });
      } else if (request.type === 'substitute') {
        const startsAt = new Date(session.starts_at);
        result = await insertReplacement(client, session, {
          startsAt, endsAt: new Date(session.ends_at), tutorId: substituteTutorId,
          changedBy: decidedBy, reason: reason || request.reason, isSubstitution: true, requestId,
        });
      } else if (request.type === 'leave') {
        result = await cancelSessionInTransaction(client, session, {
          reason: reason || request.reason, changedBy: decidedBy,
          cancelledBy: request.requester_role, requestId,
        });
      }
    }
    const decided = await repo.decideRescheduleRequest(client, id, { decision, decidedBy, reason });
    if (!decided) throw errors.invalidTransition({ entity: 'reschedule_request', status: request.status, required_status: 'pending' });
    return { request: decided, session: result };
  });
}

async function listRescheduleRequests(deps, { tenantId, filters, actor, branchIds }) {
  requireTenant(tenantId);
  const office = actor.roles.includes(ROLES.OWNER) || actor.roles.includes(ROLES.ADMIN);
  const items = await deps.db.withTenant(tenantId, (client) => repo.listRescheduleRequests(client, {
    ...filters, requestedBy: office ? null : actor.userId, branchIds: office ? branchIds : null,
  }));
  return { items };
}

module.exports = {
  listRescheduleRequests,
  listCalendarSessions, listTutorSessions, getSessionDetail,
  rescheduleSession, substituteSession, cancelSession,
  createRescheduleRequest, decideRescheduleRequest,
  resolveTutorId, resolveFamilyIds, resolveStudentIds, ensureNoConflicts,
};
