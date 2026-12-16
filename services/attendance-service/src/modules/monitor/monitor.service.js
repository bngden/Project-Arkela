'use strict';


/**
 * Logika bisnis modul "monitor" — Attendance & Session Service.
 * Aturan bisnis & transaksi: gunakan deps.db.withTenant(tenantId, async (client) => ...),
 * panggil repository dengan `client` yang sama, dan enqueueEvent(client, {...}) untuk event.
 * Validasi transisi status dengan assertTransition() dari @arkela/contracts.
 */
const { EVENTS, assertTransition } = require('@arkela/contracts');
const { enqueueEvent, errors, uuidv7 } = require('@arkela/common');
const repo = require('./monitor.repository');

const TIMEZONE = 'Asia/Jakarta';

function localDate(date = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date).filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function encodeCursor(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function decodeCursor(value, fields) {
  if (!value) return null;
  try {
    const decoded = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    if (fields.some((field) => typeof decoded[field] !== 'string')) throw new Error('format');
    return decoded;
  } catch {
    throw errors.badRequest('Cursor paginasi tidak valid.');
  }
}

function assertBranchAccess(branchIds, branchId) {
  if (branchIds !== null && !branchIds.includes(branchId)) throw errors.forbidden('Data berada di luar cakupan cabang akun.');
}

function storageFor(deps) {
  if (deps.storage?.createSignedUrl) return deps.storage;
  if (deps.config?.storage) return require('../../integrations/storage').createStorage(deps.config.storage);
  return null;
}

function tenantSignedUrl(storage, key, tenantId) {
  if (!key.startsWith(`tenants/${tenantId}/`)) throw errors.forbidden('Foto berada di luar tenant akun ini.');
  return storage.createSignedUrl(key, 900);
}

async function listMonitor(deps, { tenantId, filters, branchIds }) {
  const date = filters.date || localDate();
  if (filters.branch_id && branchIds !== null && !branchIds.includes(filters.branch_id)) {
    throw errors.forbidden('Cabang berada di luar cakupan akun.');
  }
  const cursor = decodeCursor(filters.cursor, ['starts_at', 'session_id']);
  const rows = await deps.db.withTenant(tenantId, (client) => repo.listMonitor(client, {
    date, timezone: TIMEZONE, branchId: filters.branch_id || null, branchIds,
    cursor, limit: filters.limit + 1,
  }));
  const hasMore = rows.length > filters.limit;
  const items = rows.slice(0, filters.limit);
  return {
    date,
    items,
    next_cursor: hasMore && items.length ? encodeCursor({
      starts_at: items[items.length - 1].starts_at.toISOString(),
      session_id: items[items.length - 1].session_id,
    }) : null,
  };
}

async function getDetail(deps, { tenantId, sessionId, branchIds }) {
  const detail = await deps.db.withTenant(tenantId, async (client) => {
    const session = await repo.getAttendanceDetail(client, sessionId);
    if (!session) throw errors.notFound('Presensi');
    assertBranchAccess(branchIds, session.branch_id);
    const [attendances, report] = await Promise.all([
      repo.listAttendanceRows(client, sessionId), repo.listReportEvaluations(client, sessionId),
    ]);
    return { ...session, attendances, report: report.report, students: report.students };
  });
  const storage = storageFor(deps);
  if (!storage && (detail.attendances.some((item) => item.selfie_key)
    || (detail.report?.photo_keys || []).length)) {
    throw errors.of('SERVICE_UNAVAILABLE', 'Object storage belum dikonfigurasi untuk signed URL.');
  }
  return {
    ...detail,
    attendances: detail.attendances.map(({ selfie_key: key, ...item }) => ({
      ...item, selfie_url: key ? tenantSignedUrl(storage, key, tenantId) : null,
    })),
    report: detail.report ? {
      ...detail.report,
      photo_urls: (detail.report.photo_keys || []).map((key) => tenantSignedUrl(storage, key, tenantId)),
      photo_keys: undefined,
    } : null,
  };
}

async function reviewAnomaly(deps, { tenantId, sessionId, reviewerId, requestId, body, branchIds }) {
  return deps.db.withTenant(tenantId, async (client) => {
    const context = await repo.findReviewContext(client, sessionId, { forUpdate: true });
    if (!context) throw errors.notFound('Presensi anomali');
    assertBranchAccess(branchIds, context.branch_id);
    if (!context.anomaly_flags?.length) throw errors.conflict('Presensi ini tidak memiliki anomali untuk ditinjau.');

    const targetStatus = body.decision === 'rejected' ? 'disputed' : 'reported';
    const expectedStatus = body.decision === 'rejected' ? 'reported' : 'disputed';
    assertTransition('session', context.status, targetStatus);
    if (context.status !== expectedStatus) throw errors.conflict('Status sesi tidak sesuai untuk keputusan tinjauan ini.');
    const updated = await repo.updateRunStatus(client, sessionId, context.status, targetStatus,
      body.decision === 'approved' ? new Date().toISOString() : null);
    if (!updated) throw errors.conflict('Status sesi berubah saat ditinjau.');
    await repo.insertAnomalyReview(client, {
      id: uuidv7(), tenant_id: tenantId, session_id: sessionId,
      attendance_id: context.attendance_id, decision: body.decision,
      note: body.note || null, reviewed_by: reviewerId,
    });
    const event = body.decision === 'rejected'
      ? { type: EVENTS.ATTENDANCE_DISPUTED, data: {
        session_id: sessionId, contract_id: context.contract_id, tutor_id: context.tutor_id,
        student_ids: context.student_ids, reason: body.note,
      } }
      : { type: EVENTS.ATTENDANCE_RESOLVED, data: {
        session_id: sessionId, contract_id: context.contract_id, tutor_id: context.tutor_id,
        decision: 'approved',
      } };
    await (deps.enqueueEvent || enqueueEvent)(client, {
      producer: 'attendance', type: event.type, tenantId, requestId, data: event.data,
    });
    return { session_id: sessionId, status: targetStatus, decision: body.decision };
  });
}

async function listReports(deps, { tenantId, filters, branchIds }) {
  if (filters.branch_id && branchIds !== null && !branchIds.includes(filters.branch_id)) {
    throw errors.forbidden('Cabang berada di luar cakupan akun.');
  }
  const cursor = decodeCursor(filters.cursor, ['starts_at', 'session_id', 'student_id']);
  const rows = await deps.db.withTenant(tenantId, (client) => repo.listReportReviews(client, {
    from: filters.from, to: filters.to, branchId: filters.branch_id || null,
    scoreBelow: filters.score_below, branchIds, cursor, limit: filters.limit + 1,
  }));
  const hasMore = rows.length > filters.limit;
  const items = rows.slice(0, filters.limit);
  const storage = storageFor(deps);
  if (!storage && items.some((item) => item.photo_keys?.length)) {
    throw errors.of('SERVICE_UNAVAILABLE', 'Object storage belum dikonfigurasi untuk signed URL.');
  }
  return {
    items: items.map(({ photo_keys: photoKeys, ...item }) => ({
      ...item, photo_urls: (photoKeys || []).map((key) => tenantSignedUrl(storage, key, tenantId)),
    })),
    next_cursor: hasMore && items.length ? encodeCursor({
      starts_at: items[items.length - 1].starts_at.toISOString(),
      session_id: items[items.length - 1].session_id,
      student_id: items[items.length - 1].student_id,
    }) : null,
  };
}

module.exports = { listMonitor, getDetail, reviewAnomaly, listReports, localDate, encodeCursor, decodeCursor, assertBranchAccess };
