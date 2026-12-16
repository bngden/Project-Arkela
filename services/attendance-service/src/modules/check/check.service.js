'use strict';


/**
 * Logika bisnis modul "check" — Attendance & Session Service.
 * Aturan bisnis & transaksi: gunakan deps.db.withTenant(tenantId, async (client) => ...),
 * panggil repository dengan `client` yang sama, dan enqueueEvent(client, {...}) untuk event.
 * Validasi transisi status dengan assertTransition() dari @arkela/contracts.
 */
const { EVENTS, assertTransition } = require('@arkela/contracts');
const { enqueueEvent, errors, uuidv7 } = require('@arkela/common');
const repo = require('./check.repository');

const DEFAULT_POLICY = Object.freeze({ radius_m: 200, accuracy_tolerance_m: 100, late_tolerance_min: 10 });
const EARLY_CHECK_IN_MIN = 30;
const OFFLINE_TOLERANCE_MS = 5 * 60 * 1000;

async function requireTutor(deps, session, userId, { tenantId, requestId }) {
  if (session.tutor_id === userId) return session.tutor_id;
  if (!deps.internal?.get) throw errors.of('SERVICE_UNAVAILABLE', 'Klien Master Data untuk verifikasi tentor tidak tersedia.');
  const profile = await deps.internal.get('masterdata', `/internal/tutors/by-user/${userId}`, { tenantId, requestId });
  const tutorId = profile && (profile.tutor_id || profile.id);
  if (!tutorId || (profile.user_id && profile.user_id !== userId)) throw errors.forbidden('Profil tentor untuk akun ini tidak ditemukan.');
  if (session.tutor_id !== tutorId) throw errors.forbidden('Sesi ini bukan milik tentor yang sedang login.');
  return tutorId;
}

function normalizePolicy(value) {
  const policy = value?.settings || value?.policy || value || {};
  return {
    radius_m: Number(policy.attendance_radius_m ?? policy.geofence_radius_m ?? policy.radius_m ?? DEFAULT_POLICY.radius_m),
    accuracy_tolerance_m: Number(policy.accuracy_tolerance_m ?? policy.gps_accuracy_tolerance_m ?? DEFAULT_POLICY.accuracy_tolerance_m),
    late_tolerance_min: Number(policy.late_tolerance_min ?? policy.attendance_late_tolerance_min ?? DEFAULT_POLICY.late_tolerance_min),
  };
}

async function getPolicy(deps, { tenantId, requestId }) {
  if (!deps.internal?.get) return DEFAULT_POLICY;
  try {
    const response = await deps.internal.get('tenant', '/internal/settings', { tenantId, requestId });
    return normalizePolicy(response);
  } catch (error) {
    // TNT-19 masih berupa stub di Tenant Service; gunakan kebijakan default PRD sampai endpoint tersedia.
    if (error.code === 'NOT_IMPLEMENTED' || error.status === 501) return DEFAULT_POLICY;
    throw error;
  }
}

function anomalyFlags({ distance, policy, accuracy, samples, deviceTime, serverTime, startsAt }) {
  const flags = [];
  if (distance !== null && distance > policy.radius_m) flags.push('OUT_OF_RADIUS');
  if (accuracy > policy.accuracy_tolerance_m) flags.push('LOW_ACCURACY');
  if (samples.length >= 2 && samples.every((point) => point.lat === samples[0].lat && point.lng === samples[0].lng)) flags.push('MOCK_SUSPECTED');
  if (serverTime.getTime() - new Date(startsAt).getTime() > policy.late_tolerance_min * 60_000) flags.push('LATE');
  if (Math.abs(serverTime.getTime() - new Date(deviceTime).getTime()) > OFFLINE_TOLERANCE_MS) flags.push('OFFLINE_SYNC');
  return flags;
}

function validateSessionWindow(session, serverTime) {
  if (session.status === 'on_hold') throw errors.of('QUOTA_LOCKED');
  if (session.status !== 'scheduled') throw errors.conflict('Sesi tidak sedang menunggu check-in.');
  if (serverTime.getTime() < new Date(session.starts_at).getTime() - EARLY_CHECK_IN_MIN * 60_000) {
    throw errors.badRequest('Check-in baru dapat dilakukan 30 menit sebelum sesi dimulai.');
  }
}

async function getSession(deps, { tenantId, sessionId, requestId }) {
  if (!deps.internal?.get) throw errors.of('SERVICE_UNAVAILABLE', 'Klien Scheduling Service tidak tersedia.');
  const session = await deps.internal.get('scheduling', `/internal/sessions/${sessionId}`, { tenantId, requestId });
  if (!session?.id) throw errors.notFound('Sesi');
  return session;
}

async function checkIn(deps, { tenantId, sessionId, tutorId, requestId, body, storage, now = () => new Date() }) {
  const session = await getSession(deps, { tenantId, sessionId, requestId });
  await requireTutor(deps, session, tutorId, { tenantId, requestId });
  const serverTime = now();
  validateSessionWindow(session, serverTime);
  const policy = await getPolicy(deps, { tenantId, requestId });
  const result = await deps.db.withTenant(tenantId, async (client) => {
    assertTransition('session', session.status, 'ongoing');
    let run = await repo.getSessionRun(client, sessionId, { forUpdate: true });
    if (run) throw errors.conflict('Check-in untuk sesi ini sudah tercatat.');
    run = await repo.insertSessionRun(client, tenantId, session);
    const distance = session.mode === 'online' || !session.reference_point ? null : await repo.measureDistance(client, {
      lat: body.lat, lng: body.lng, referencePoint: session.reference_point,
    });
    const flags = anomalyFlags({
      distance, policy, accuracy: body.accuracy_m, samples: body.samples,
      deviceTime: body.device_time, serverTime, startsAt: session.starts_at,
    });
    if (flags.includes('OUT_OF_RADIUS') && !body.reason) throw errors.validation({ reason: 'Alasan wajib diisi jika berada di luar radius geofence.' });
    let selfieKey;
    try {
      selfieKey = await storage.uploadSelfie({ tenantId, sessionId, base64: body.selfie_base64, mimeType: body.selfie_mime_type });
    } catch (error) {
      if (error instanceof TypeError) throw errors.validation({ selfie_base64: error.message });
      throw error;
    }
    const attendance = await repo.insertAttendance(client, {
      id: uuidv7(), tenantId, sessionId, type: 'check_in', body,
      selfieKey, distance, flags,
    });
    await repo.updateCheckedIn(client, sessionId, attendance.server_time);
    await (deps.enqueueEvent || enqueueEvent)(client, {
      producer: 'attendance', type: EVENTS.SESSION_CHECKED_IN, tenantId, requestId,
      data: {
        session_id: sessionId, contract_id: session.contract_id, tutor_id: session.tutor_id,
        mode: session.mode, checked_in_at: new Date(attendance.server_time).toISOString(), anomaly_flags: flags,
      },
    });
    return { session_id: sessionId, status: 'ongoing', distance_m: distance, anomaly_flags: flags };
  });
  return result;
}

async function checkOut(deps, { tenantId, sessionId, tutorId, requestId, body, now = () => new Date() }) {
  const serverTime = now();
  const policy = await getPolicy(deps, { tenantId, requestId });
  const scheduledSession = await getSession(deps, { tenantId, sessionId, requestId });
  await requireTutor(deps, scheduledSession, tutorId, { tenantId, requestId });
  return deps.db.withTenant(tenantId, async (client) => {
    const run = await repo.getSessionRun(client, sessionId, { forUpdate: true });
    if (!run) throw errors.notFound('Sesi');
    await requireTutor(deps, run, tutorId, { tenantId, requestId });
    assertTransition('session', run.status, 'done');
    const checkIn = await repo.findAttendance(client, sessionId, 'check_in');
    const checkoutDistance = run.mode === 'online' || !scheduledSession.reference_point ? null : await repo.measureDistance(client, {
      lat: body.lat, lng: body.lng, referencePoint: scheduledSession.reference_point,
    });
    const actualDuration = Math.max(0, Math.floor((serverTime.getTime() - new Date(run.checked_in_at || checkIn?.server_time).getTime()) / 60_000));
    const scheduledDuration = Math.max(1, Math.floor((new Date(run.ends_at) - new Date(run.starts_at)) / 60_000));
    if (actualDuration < scheduledDuration * 0.5 && !body.reason) throw errors.badRequest('Alasan wajib diisi jika durasi sesi kurang dari 50%.');
    const flags = anomalyFlags({
      distance: checkoutDistance, policy, accuracy: body.accuracy_m, samples: body.samples,
      deviceTime: body.device_time, serverTime, startsAt: run.starts_at,
    });
    if (flags.includes('OUT_OF_RADIUS') && !body.reason) throw errors.validation({ reason: 'Alasan wajib diisi jika berada di luar radius geofence.' });
    const attendance = await repo.insertAttendance(client, {
      id: uuidv7(), tenantId, sessionId, type: 'check_out', body,
      distance: checkoutDistance, flags,
    });
    await repo.updateCheckedOut(client, sessionId, attendance.server_time, actualDuration);
    await (deps.enqueueEvent || enqueueEvent)(client, {
      producer: 'attendance', type: EVENTS.SESSION_CHECKED_OUT, tenantId, requestId,
      data: { session_id: sessionId, checked_out_at: new Date(attendance.server_time).toISOString(), actual_duration_min: actualDuration },
    });
    return { session_id: sessionId, status: 'done', checked_out_at: attendance.server_time, actual_duration_min: actualDuration };
  });
}

async function submitReport(deps, { tenantId, sessionId, tutorId, requestId, body, now = () => new Date() }) {
  return deps.db.withTenant(tenantId, async (client) => {
    const run = await repo.getSessionRun(client, sessionId, { forUpdate: true });
    if (!run) throw errors.notFound('Sesi');
    await requireTutor(deps, run, tutorId, { tenantId, requestId });
    assertTransition('session', run.status, 'reported');
    if (run.status !== 'done') throw errors.conflict('Sesi harus check-out sebelum laporan dikirim.');
    if (body.students.length !== run.student_ids.length || body.students.some((item) => !run.student_ids.includes(item.student_id))) {
      throw errors.validation({ students: 'Evaluasi harus memuat setiap siswa sesi tepat satu kali.' });
    }
    const reportedAt = now();
    await repo.insertReport(client, { tenantId, sessionId, body, editableUntil: new Date(reportedAt.getTime() + 2 * 60 * 60 * 1000) });
    await repo.replaceStudentEvaluations(client, { tenantId, sessionId, students: body.students, makeId: uuidv7 });
    await repo.markReported(client, sessionId, reportedAt);
    const actualDuration = Number(run.actual_duration_min || 0);
    await (deps.enqueueEvent || enqueueEvent)(client, {
      producer: 'attendance', type: EVENTS.SESSION_REPORTED, tenantId, requestId,
      data: {
        session_id: sessionId, contract_id: run.contract_id, tutor_id: run.tutor_id,
        branch_id: run.branch_id, mode: run.mode, is_substitution: run.is_substitution,
        starts_at: new Date(run.starts_at).toISOString(), actual_duration_min: actualDuration,
        reported_at: reportedAt.toISOString(),
        students: body.students.map((student) => ({
          student_id: student.student_id, attendance: student.attendance,
          understanding_score: student.understanding_score ?? null,
          note_for_parent: student.note_for_parent ?? null,
        })),
      },
    });
    return { session_id: sessionId, status: 'reported', reported_at: reportedAt.toISOString(), editable_until: new Date(reportedAt.getTime() + 2 * 60 * 60 * 1000).toISOString() };
  });
}

async function updateReport(deps, { tenantId, sessionId, tutorId, body, now = () => new Date() }) {
  return deps.db.withTenant(tenantId, async (client) => {
    const report = await repo.getReportContext(client, sessionId, { forUpdate: true });
    if (!report) throw errors.notFound('Laporan sesi');
    await requireTutor(deps, report, tutorId, { tenantId });
    if (now().getTime() > new Date(report.editable_until).getTime()) throw errors.conflict('Batas perubahan laporan 2 jam telah lewat.');
    if (body.students.length !== report.student_ids.length || body.students.some((item) => !report.student_ids.includes(item.student_id))) {
      throw errors.validation({ students: 'Evaluasi harus memuat setiap siswa sesi tepat satu kali.' });
    }
    await repo.updateReport(client, { sessionId, body });
    await repo.replaceStudentEvaluations(client, { tenantId, sessionId, students: body.students, makeId: uuidv7 });
    return { session_id: sessionId, status: 'reported', updated_at: now().toISOString() };
  });
}

module.exports = { checkIn, checkOut, submitReport, updateReport, anomalyFlags, normalizePolicy, getPolicy };
