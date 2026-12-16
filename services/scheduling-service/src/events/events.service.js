'use strict';

const { enqueueEvent, uuidv7, errors } = require('@arkela/common');
const { EVENTS, assertTransition } = require('@arkela/contracts');
const { generateSessions } = require('../modules/schedules/generate-sessions');
const repo = require('./events.repository');

const DEFAULT_TIMEZONE = 'Asia/Jakarta';

async function emit(deps, client, event) {
  return (deps.enqueueEvent || enqueueEvent)(client, event);
}

async function recordStatus(client, session, toStatus, { reason = null, reportedAt = null } = {}) {
  if (session.status === toStatus) return session;
  const fromStatus = session.status;
  assertTransition('session', fromStatus, toStatus);
  const updated = await repo.updateSessionStatus(client, session.id, toStatus, { reason, reportedAt });
  if (!updated) return null;
  await repo.insertStatusHistory(client, {
    id: uuidv7(), tenant_id: session.tenant_id, session_id: session.id,
    from_status: fromStatus, to_status: toStatus, reason, changed_by: null,
  });
  return { ...session, ...updated };
}

function nextDate(dateText) {
  const date = new Date(`${dateText}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

function localToday(timezone = DEFAULT_TIMEZONE) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date()).filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

async function createSessions(client, tenantId, snapshot, patterns, startDate, count, timezone) {
  if (!count || !patterns.length || !snapshot.tutor_id) return [];
  const generated = generateSessions(patterns, startDate, count, timezone, []);
  let patternRows = patterns;
  if (!patterns.every((pattern) => pattern.id)) {
    patternRows = [];
    for (const pattern of patterns) {
      patternRows.push(await repo.insertSchedulePattern(client, {
        id: uuidv7(), tenant_id: tenantId, contract_id: snapshot.contract_id,
        weekday: pattern.weekday, start_time: pattern.start_time, end_time: pattern.end_time,
        valid_from: startDate,
      }));
    }
  }
  const sessions = [];
  for (const value of generated) {
    const session = await repo.insertSession(client, {
      id: uuidv7(), tenant_id: tenantId, branch_id: snapshot.branch_id,
      contract_id: snapshot.contract_id, schedule_pattern_id: patternRows[value.pattern_index].id,
      tutor_id: snapshot.tutor_id, room_id: snapshot.room_id, mode: snapshot.mode,
      starts_at: value.starts_at, ends_at: value.ends_at,
      reference_point: snapshot.reference_point, meeting_url: snapshot.meeting_url,
    });
    await repo.insertSessionStudents(client, tenantId, session.id, snapshot.student_ids || []);
    sessions.push(session);
  }
  return sessions;
}

async function handleContractCreated(deps, event, { client, logger } = {}) {
  const data = event.data;
  const snapshot = await repo.upsertContractSnapshot(client, event.tenant_id, data);
  if (data.tutor_id && data.schedule_type === 'fixed' && data.status === 'active' && data.schedule.length) {
    const current = await repo.listContractSessions(client, data.contract_id);
    if (current.length) return;
    const patternRows = [];
    for (const pattern of data.schedule) {
      patternRows.push(await repo.insertSchedulePattern(client, {
        id: uuidv7(), tenant_id: event.tenant_id, contract_id: data.contract_id,
        weekday: pattern.weekday, start_time: pattern.start_time, end_time: pattern.end_time,
        valid_from: data.start_date,
      }));
    }
    const generated = generateSessions(data.schedule, data.start_date, data.quota_total, DEFAULT_TIMEZONE, []);
    const sessions = [];
    for (const value of generated) {
      const session = await repo.insertSession(client, {
        id: uuidv7(), tenant_id: event.tenant_id, branch_id: data.branch_id,
        contract_id: data.contract_id, schedule_pattern_id: patternRows[value.pattern_index].id,
        tutor_id: data.tutor_id, room_id: data.room_id, mode: data.mode,
        starts_at: value.starts_at, ends_at: value.ends_at,
        reference_point: data.reference_point, meeting_url: data.meeting_url,
      });
      await repo.insertSessionStudents(client, event.tenant_id, session.id, data.student_ids);
      sessions.push(session);
    }
    if (sessions.length) await emit(deps, client, {
      producer: 'scheduling', type: EVENTS.SESSION_GENERATED,
      tenantId: event.tenant_id, requestId: event.request_id,
      data: { contract_id: data.contract_id, session_ids: sessions.map((session) => session.id) },
    });
  } else if (data.tutor_id && data.schedule_type === 'fixed' && data.status === 'active' && logger) {
    logger.warn({ contract_id: data.contract_id }, 'kontrak fixed aktif tidak memiliki pola jadwal; sesi belum dibangkitkan');
  }
  return snapshot;
}

async function handleContractUpdated(_deps, event, { client } = {}) {
  const { contract_id: contractId, changes, effective_from: effectiveFrom } = event.data;
  await repo.updateContractSnapshot(client, contractId, changes);
  if (changes.tutor_id && effectiveFrom) {
    await repo.updateScheduledTutor(client, contractId, changes.tutor_id, effectiveFrom);
  }
}

async function handleContractCancelled(deps, event, { client } = {}) {
  const { contract_id: contractId, reason } = event.data;
  const snapshot = await repo.getContractSnapshot(client, contractId, { forUpdate: true });
  if (snapshot && snapshot.status !== 'cancelled') {
    assertTransition('contract', snapshot.status, 'cancelled');
    await repo.updateContractSnapshot(client, contractId, { status: 'cancelled' });
  }
  const sessions = await repo.listFutureContractSessions(client, contractId);
  for (const session of sessions) {
    if (session.status === 'cancelled') continue;
    const updated = await recordStatus(client, session, 'cancelled', { reason });
    if (!updated) continue;
    await emit(deps, client, {
      producer: 'scheduling', type: EVENTS.SESSION_CANCELLED,
      tenantId: event.tenant_id, requestId: event.request_id,
      data: { session_id: session.id, contract_id: contractId, cancelled_by: 'system', reason },
    });
  }
  const jobOrders = await repo.listOpenJobOrders(client, contractId);
  for (const order of jobOrders) {
    assertTransition('job_order', order.status, 'cancelled');
    await repo.cancelJobOrder(client, order.id);
  }
}

async function handleTutorStatusChanged(_deps, event, { client, logger } = {}) {
  const { tutor_id: tutorId, from, to } = event.data;
  if (from !== to) assertTransition('tutor', from, to);
  if (!['suspended', 'blocked'].includes(to)) return;
  assertTransition('job_application', 'submitted', 'withdrawn');
  const applications = await repo.withdrawSubmittedApplications(client, tutorId);
  const sessions = await repo.listUpcomingTutorSessions(client, tutorId);
  if (sessions.length && logger) logger.warn({ tutor_id: tutorId, session_ids: sessions.map((session) => session.id) }, 'Admin perlu meninjau sesi mendatang milik tentor yang diblokir');
  return { withdrawn_applications: applications.length, upcoming_sessions: sessions.length };
}

async function handleSessionCheckedIn(_deps, event, { client } = {}) {
  const session = await repo.getSession(client, event.data.session_id, { forUpdate: true });
  if (!session) throw errors.notFound('Sesi');
  await recordStatus(client, session, 'ongoing', { reason: 'Check-in diterima dari Attendance.' });
}

async function handleSessionReported(_deps, event, { client } = {}) {
  let session = await repo.getSession(client, event.data.session_id, { forUpdate: true });
  if (!session) throw errors.notFound('Sesi');
  // Event reports imply completion; the published state machine has no direct ongoing -> reported edge.
  if (session.status === 'ongoing') {
    session = await recordStatus(client, session, 'done', { reason: 'Sesi selesai dan dilaporkan Attendance.' });
  }
  if (!session || session.status === 'reported') return;
  await recordStatus(client, session, 'reported', {
    reason: 'Laporan sesi diterima dari Attendance.', reportedAt: event.data.reported_at,
  });
}

async function handleSessionNoShow(_deps, event, { client } = {}) {
  const session = await repo.getSession(client, event.data.session_id, { forUpdate: true });
  if (!session) throw errors.notFound('Sesi');
  await recordStatus(client, session, 'no_show', { reason: 'Ketidakhadiran dilaporkan oleh Attendance.' });
}

async function handleAttendanceDisputed(_deps, event, { client } = {}) {
  const session = await repo.getSession(client, event.data.session_id, { forUpdate: true });
  if (!session) throw errors.notFound('Sesi');
  await recordStatus(client, session, 'disputed', { reason: event.data.reason });
}

async function handleAttendanceResolved(_deps, event, { client } = {}) {
  const session = await repo.getSession(client, event.data.session_id, { forUpdate: true });
  if (!session) throw errors.notFound('Sesi');
  const toStatus = event.data.decision === 'approved' ? 'reported' : 'cancelled';
  await recordStatus(client, session, toStatus, {
    reason: event.data.decision === 'approved' ? 'Sengketa presensi disetujui.' : 'Sengketa presensi dibatalkan.',
    reportedAt: event.data.decision === 'approved' ? new Date().toISOString() : null,
  });
}

async function handleQuotaExhausted(_deps, event, { client } = {}) {
  const { contract_id: contractId, student_id: studentId, unpaid_invoice_id: invoiceId } = event.data;
  if (!invoiceId) return;
  const snapshot = await repo.getContractSnapshot(client, contractId, { forUpdate: true });
  if (snapshot && snapshot.status === 'active') {
    assertTransition('contract', 'active', 'paused');
    await repo.updateContractSnapshot(client, contractId, { status: 'paused' });
  } else if (snapshot && !['paused', 'active'].includes(snapshot.status)) {
    return;
  }
  const session = await repo.getNextStudentSession(client, contractId, studentId);
  if (!session) return;
  await recordStatus(client, session, 'on_hold', { reason: `Hard-lock kuota: invoice ${invoiceId} belum lunas.` });
}

async function handleInvoicePaid(deps, event, { client, logger } = {}) {
  const { contract_id: contractId, quota_added: quotaAdded } = event.data;
  if (!contractId) return;
  const snapshot = await repo.getContractSnapshot(client, contractId, { forUpdate: true });
  if (!snapshot) throw new Error(`Snapshot kontrak ${contractId} belum tersedia untuk invoice.paid.`);
  if (snapshot.status === 'paused') {
    assertTransition('contract', 'paused', 'active');
    await repo.updateContractSnapshot(client, contractId, { status: 'active' });
  } else if (snapshot.status !== 'active') {
    return { resumed_sessions: 0, generated_sessions: 0 };
  }
  const heldSessions = await repo.listFutureContractSessions(client, contractId, ['on_hold']);
  for (const session of heldSessions) await recordStatus(client, session, 'scheduled', { reason: 'Invoice dibayar; hard-lock kuota dilepas.' });

  let generated = [];
  if (quotaAdded > 0) {
    await repo.updateContractSnapshot(client, contractId, { quota_total: Number(snapshot.quota_total) + quotaAdded });
  }
  if (quotaAdded > 0 && snapshot.tutor_id) {
    const patterns = await repo.listActivePatterns(client, contractId);
    if (patterns.length) {
      const latestDate = await repo.getLatestSessionLocalDate(client, contractId, DEFAULT_TIMEZONE);
      const startDate = latestDate ? nextDate(latestDate) : localToday(DEFAULT_TIMEZONE);
      generated = await createSessions(client, event.tenant_id, snapshot, patterns, startDate, quotaAdded, DEFAULT_TIMEZONE);
      await emit(deps, client, {
        producer: 'scheduling', type: EVENTS.SESSION_GENERATED,
        tenantId: event.tenant_id, requestId: event.request_id,
        data: { contract_id: contractId, session_ids: generated.map((session) => session.id) },
      });
    } else if (logger) {
      logger.warn({ contract_id: contractId, invoice_id: event.data.invoice_id }, 'kuota invoice dibayar tetapi pola jadwal belum tersedia');
    }
  }
  return { resumed_sessions: heldSessions.length, generated_sessions: generated.length };
}

module.exports = {
  handleContractCreated, handleContractUpdated, handleContractCancelled,
  handleTutorStatusChanged, handleSessionCheckedIn, handleSessionReported,
  handleSessionNoShow, handleAttendanceDisputed, handleAttendanceResolved,
  handleQuotaExhausted, handleInvoicePaid,
};
