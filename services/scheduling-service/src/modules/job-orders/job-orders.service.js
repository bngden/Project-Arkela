'use strict';

const { errors, enqueueEvent, uuidv7 } = require('@arkela/common');
const { EVENTS, assertTransition } = require('@arkela/contracts');
const repo = require('./job-orders.repository');
const internalService = require('../internal/internal.service');

const DEFAULT_APPLICATION_DAYS = 7;

function requireTenant(tenantId) {
  if (!tenantId) throw errors.badRequest('Konteks tenant tidak ditemukan.');
}

function assertBranchAccess(branchIds, branchId) {
  if (branchIds !== null && (!Array.isArray(branchIds) || !branchIds.includes(branchId))) {
    throw errors.forbidden('Akses ke cabang tiket tidak diizinkan.');
  }
}

function firstText(...values) {
  return values.find((value) => typeof value === 'string' && value.trim())?.trim() || null;
}

function tutorList(response) {
  if (Array.isArray(response)) return response;
  if (response && Array.isArray(response.data)) return response.data;
  if (response && Array.isArray(response.items)) return response.items;
  if (response && Array.isArray(response.tutors)) return response.tutors;
  return [];
}

function tutorIdOf(tutor) {
  return typeof tutor === 'string' ? tutor : tutor && (tutor.id || tutor.tutor_id);
}

function eligibilityQuery(jobOrder) {
  const params = new URLSearchParams();
  params.set('subject_ids', (jobOrder.subject_ids || []).join(','));
  if (jobOrder.level_id) params.set('level_id', jobOrder.level_id);
  if (jobOrder.gender_requirement && jobOrder.gender_requirement !== 'any') params.set('gender', jobOrder.gender_requirement);
  if (jobOrder.district) params.set('district', jobOrder.district);
  return params.toString();
}

async function getEligibleTutorRecords(deps, jobOrder, { tenantId, requestId }) {
  const response = await deps.internal.get(
    'masterdata', `/internal/tutors/eligible?${eligibilityQuery(jobOrder)}`, { tenantId, requestId },
  );
  return tutorList(response);
}

async function resolveTutorForUser(deps, tutorRecords, userId, { tenantId, requestId }) {
  if (!userId) throw errors.forbidden('Identitas pengguna tentor tidak tersedia.');
  for (const record of tutorRecords) {
    const tutorId = tutorIdOf(record);
    if (!tutorId) continue;
    if (tutorId === userId && (!record || typeof record !== 'object' || !record.user_id || record.user_id === userId)) {
      return { tutorId, profile: typeof record === 'object' ? record : null };
    }
    if (record && typeof record === 'object' && record.user_id === userId) {
      return { tutorId, profile: record };
    }
    const profile = await deps.internal.get('masterdata', `/internal/tutors/${tutorId}`, { tenantId, requestId });
    if (profile && profile.user_id === userId && (!profile.status || profile.status === 'approved')) {
      return { tutorId, profile };
    }
  }
  return null;
}

async function getTutorProfile(deps, tutorId, { tenantId, requestId }) {
  if (!deps.internal) throw errors.of('SERVICE_UNAVAILABLE', 'Klien internal tidak tersedia.');
  const profile = await deps.internal.get('masterdata', `/internal/tutors/${tutorId}`, { tenantId, requestId });
  if (!profile || profile.id !== tutorId || profile.status !== 'approved') {
    throw errors.forbidden('Tentor tidak aktif atau tidak dapat diverifikasi.');
  }
  return profile;
}

function distanceKm(a, b) {
  if (!a || !b || !Number.isFinite(Number(a.lat)) || !Number.isFinite(Number(a.lng))
      || !Number.isFinite(Number(b.lat)) || !Number.isFinite(Number(b.lng))) return null;
  const toRad = (value) => (Number(value) * Math.PI) / 180;
  const dLat = toRad(Number(b.lat) - Number(a.lat));
  const dLng = toRad(Number(b.lng) - Number(a.lng));
  const lat1 = toRad(Number(a.lat));
  const lat2 = toRad(Number(b.lat));
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return Math.round(6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)) * 10) / 10;
}

function encodeCursor(row) {
  return Buffer.from(JSON.stringify({ created_at: row.created_at, id: row.id })).toString('base64url');
}

function decodeCursor(cursor) {
  if (!cursor) return {};
  try {
    const value = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (!value || typeof value.created_at !== 'string' || !Number.isFinite(Date.parse(value.created_at))
        || typeof value.id !== 'string') throw new Error('cursor invalid');
    return { cursorCreatedAt: value.created_at, cursorId: value.id };
  } catch {
    throw errors.validation({ cursor: 'Cursor tidak valid.' });
  }
}

async function publishJobOrder(deps, { tenantId, contractId, createdBy, requestId, branchIds = null }) {
  requireTenant(tenantId);
  if (!deps.internal) throw errors.of('SERVICE_UNAVAILABLE', 'Klien internal tidak tersedia.');
  const contract = await deps.internal.get('contract', `/internal/contracts/${contractId}`, { tenantId, requestId });
  if (!contract || contract.status !== 'open') {
    throw errors.invalidTransition({ entity: 'contract', status: contract && contract.status, required_status: 'open' });
  }
  assertBranchAccess(branchIds, contract.branch_id);
  const subjectIds = contract.subject_ids || [];
  if (!contract.branch_id || !Array.isArray(contract.student_ids) || !contract.student_ids.length || !subjectIds.length) {
    throw errors.of('SERVICE_UNAVAILABLE', 'Detail kontrak belum menyediakan cabang, siswa, dan mata pelajaran untuk Bursa.');
  }
  const params = new URLSearchParams();
  params.set('subject_ids', subjectIds.join(','));
  if (contract.level_id) params.set('level_id', contract.level_id);
  if (contract.gender_requirement) params.set('gender', contract.gender_requirement);
  const district = firstText(contract.district, contract.branch_district);
  if (district) params.set('district', district);
  const eligibleResponse = await deps.internal.get('masterdata', `/internal/tutors/eligible?${params.toString()}`, { tenantId, requestId });
  const eligible = tutorList(eligibleResponse);
  const eligibleTutorIds = eligible.map((tutor) => typeof tutor === 'string' ? tutor : tutor.id || tutor.tutor_id)
    .filter((id) => typeof id === 'string');
  const subjectsText = firstText(contract.subjects_text, contract.subject_names && contract.subject_names.join(', '))
    || subjectIds.join(', ');
  const levelText = firstText(contract.level_text, contract.level_name) || 'Jenjang sesuai kebutuhan siswa';
  const now = new Date();
  const applyDeadline = contract.apply_deadline ? new Date(contract.apply_deadline) : new Date(now.getTime() + DEFAULT_APPLICATION_DAYS * 86400000);
  if (!Number.isFinite(applyDeadline.getTime()) || applyDeadline <= now) throw errors.badRequest('Batas lamaran kontrak tidak valid.');

  return deps.db.withTenant(tenantId, async (client) => {
    const existing = await repo.findByContract(client, contractId);
    if (existing) return existing;
    const number = await repo.nextNumber(client, tenantId);
    const jobOrder = await repo.insertJobOrder(client, {
      id: uuidv7(), tenant_id: tenantId, contract_id: contractId, branch_id: contract.branch_id,
      code: `C-${number}`, summary: firstText(contract.job_summary, contract.summary) || `Kebutuhan pengajar ${subjectsText}`,
      subjects_text: subjectsText.slice(0, 200), level_text: levelText.slice(0, 60),
      mode: contract.mode, district, gender_requirement: contract.gender_requirement || 'any',
      subject_ids: subjectIds, level_id: contract.level_id || null,
      fee_display: Number(contract.tutor_fee_per_session ?? contract.fee_display ?? 0),
      duration_min: Number(contract.session_duration_min),
      schedule_preference: contract.schedule_preference || null,
      apply_deadline: applyDeadline.toISOString(), eligible_tutor_ids: eligibleTutorIds,
      created_by: createdBy || null,
    });
    await enqueueEvent(client, {
      producer: 'scheduling', type: EVENTS.JOB_ORDER_OPENED, tenantId, requestId,
      data: { job_order_id: jobOrder.id, code: jobOrder.code, contract_id: contractId, eligible_tutor_ids: eligibleTutorIds },
    });
    return jobOrder;
  });
}

async function listJobOrders(deps, { tenantId, filters, branchIds }) {
  requireTenant(tenantId);
  const cursor = decodeCursor(filters.cursor);
  return deps.db.withTenant(tenantId, async (client) => {
    const rows = await repo.listJobOrders(client, {
      status: filters.status, branchId: filters.branch_id, branchIds,
      ...cursor, limit: filters.limit + 1,
    });
    const hasMore = rows.length > filters.limit;
    const items = rows.slice(0, filters.limit);
    return { items, next_cursor: hasMore && items.length ? encodeCursor(items[items.length - 1]) : null };
  });
}

async function listApplications(deps, { tenantId, jobOrderId, requestId, branchIds = null }) {
  requireTenant(tenantId);
  const jobOrder = await deps.db.withTenant(tenantId, (client) => repo.findJobOrder(client, jobOrderId));
  if (!jobOrder) throw errors.notFound('Tiket Bursa');
  assertBranchAccess(branchIds, jobOrder.branch_id);
  const applicants = await deps.db.withTenant(tenantId, async (client) => {
    const applications = await repo.listApplicants(client, jobOrderId);
    const workloads = await repo.getTutorWorkloads(client, applications.map((app) => app.tutor_id));
    return { applications, workloads: new Map(workloads.map((row) => [row.tutor_id, Number(row.workload)])) };
  });
  const profiles = await Promise.all(applicants.applications.map(async (application) => {
    try {
      return await deps.internal.get('masterdata', `/internal/tutors/${application.tutor_id}`, { tenantId, requestId });
    } catch {
      return null;
    }
  }));
  const items = applicants.applications.map((application, index) => {
    const profile = profiles[index] || {};
    const tutorPoint = profile.reference_point || profile.domicile_point || profile.location || null;
    return {
      ...application,
      tutor: profile,
      distance_km: distanceKm(application.reference_point, tutorPoint),
      rating: Number.isFinite(Number(profile.rating)) ? Number(profile.rating) : null,
      workload_next_7_days: applicants.workloads.get(application.tutor_id) || 0,
    };
  });
  items.sort((a, b) => {
    if (a.distance_km === null && b.distance_km !== null) return 1;
    if (b.distance_km === null && a.distance_km !== null) return -1;
    if (a.distance_km !== b.distance_km) return (a.distance_km || 0) - (b.distance_km || 0);
    if (a.rating === null && b.rating !== null) return 1;
    if (b.rating === null && a.rating !== null) return -1;
    if (a.rating !== b.rating) return (b.rating || 0) - (a.rating || 0);
    return a.workload_next_7_days - b.workload_next_7_days;
  });
  return { job_order_id: jobOrderId, items };
}

function formatMoney(amount) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(amount));
}

async function getBroadcastText(deps, { tenantId, jobOrderId, branchIds = null }) {
  requireTenant(tenantId);
  return deps.db.withTenant(tenantId, async (client) => {
    const jobOrder = await repo.findJobOrder(client, jobOrderId);
    if (!jobOrder) throw errors.notFound('Tiket Bursa');
    assertBranchAccess(branchIds, jobOrder.branch_id);
    const applicationPath = `/j/${encodeURIComponent(jobOrder.code)}`;
    const text = [
      '📣 LOWONGAN PENGAJAR ARKELA',
      `Kode: ${jobOrder.code}`,
      `Jenjang: ${jobOrder.level_text}`,
      `Mata pelajaran: ${jobOrder.subjects_text}`,
      `Wilayah: ${jobOrder.district || 'Hubungi admin untuk detail wilayah'}`,
      `Mode: ${jobOrder.mode}`,
      `Jadwal: ${jobOrder.schedule_preference || 'Dikoordinasikan'}`,
      `Durasi: ${jobOrder.duration_min} menit per sesi`,
      `Honor: ${formatMoney(jobOrder.fee_display)} per sesi`,
      `Daftar: ${applicationPath}`,
    ].join('\n');
    return { job_order_id: jobOrder.id, code: jobOrder.code, broadcast_text: text, application_path: applicationPath };
  });
}

async function listTutorJobOrders(deps, { tenantId, userId, requestId }) {
  requireTenant(tenantId);
  if (!deps.internal) throw errors.of('SERVICE_UNAVAILABLE', 'Klien internal tidak tersedia.');
  const orders = await deps.db.withTenant(tenantId, (client) => repo.listOpenOrdersForTutor(client));
  const matching = [];
  for (const order of orders) {
    const records = await getEligibleTutorRecords(deps, order, { tenantId, requestId });
    const resolved = await resolveTutorForUser(deps, records, userId, { tenantId, requestId });
    if (resolved && order.eligible_tutor_ids.includes(resolved.tutorId)) matching.push(order);
  }
  return { items: matching };
}

async function applyToJobOrder(deps, { tenantId, jobOrderId, userId, input, requestId }) {
  requireTenant(tenantId);
  if (!deps.internal) throw errors.of('SERVICE_UNAVAILABLE', 'Klien internal tidak tersedia.');
  const jobOrder = await deps.db.withTenant(tenantId, (client) => repo.findJobOrder(client, jobOrderId));
  if (!jobOrder) throw errors.notFound('Tiket Bursa');
  if (jobOrder.status !== 'open' || new Date(jobOrder.apply_deadline) <= new Date()) {
    throw errors.invalidTransition({ entity: 'job_order', status: jobOrder.status, required_status: 'open' });
  }
  const eligibleRecords = await getEligibleTutorRecords(deps, jobOrder, { tenantId, requestId });
  const resolved = await resolveTutorForUser(deps, eligibleRecords, userId, { tenantId, requestId });
  if (!resolved || !jobOrder.eligible_tutor_ids.includes(resolved.tutorId)) {
    throw errors.forbidden('Tentor tidak memenuhi syarat untuk tiket ini.');
  }
  return deps.db.withTenant(tenantId, async (client) => {
    const locked = await repo.lockJobOrder(client, jobOrderId);
    if (!locked || locked.status !== 'open' || new Date(locked.apply_deadline) <= new Date()) {
      throw errors.invalidTransition({ entity: 'job_order', status: locked && locked.status, required_status: 'open' });
    }
    const existing = await repo.findApplication(client, jobOrderId, resolved.tutorId);
    if (existing) throw errors.conflict('Tentor sudah pernah mengirim lamaran untuk tiket ini.');
    try {
      return await repo.insertApplication(client, {
        id: uuidv7(), tenantId, jobOrderId, tutorId: resolved.tutorId,
        note: input.note, proposedTime: input.proposed_time,
      });
    } catch (error) {
      if (error.code === '23505') throw errors.conflict('Tentor sudah pernah mengirim lamaran untuk tiket ini.');
      throw error;
    }
  });
}

async function withdrawApplication(deps, { tenantId, jobOrderId, applicationId, userId, requestId }) {
  requireTenant(tenantId);
  const application = await deps.db.withTenant(tenantId, (client) => repo.findApplicationById(client, jobOrderId, applicationId));
  if (!application) throw errors.notFound('Lamaran');
  const tutor = await deps.internal.get('masterdata', `/internal/tutors/${application.tutor_id}`, { tenantId, requestId });
  if (!tutor || tutor.user_id !== userId) throw errors.forbidden('Lamaran ini bukan milik tentor yang sedang login.');
  return deps.db.withTenant(tenantId, async (client) => {
    const order = await repo.lockJobOrder(client, jobOrderId);
    if (!order) throw errors.notFound('Tiket Bursa');
    if (order.status !== 'open') throw errors.invalidTransition({ entity: 'job_order', status: order.status, required_status: 'open' });
    const current = await repo.findApplicationById(client, jobOrderId, applicationId);
    if (!current || current.tutor_id !== application.tutor_id) throw errors.notFound('Lamaran');
    assertTransition('job_application', current.status, 'withdrawn');
    const withdrawn = await repo.withdrawApplication(client, applicationId);
    if (!withdrawn) throw errors.invalidTransition({ entity: 'job_application', status: current.status, required_status: 'submitted' });
    return withdrawn;
  });
}

async function assignTutor(deps, { tenantId, jobOrderId, tutorId, branchIds = null, requestId }) {
  requireTenant(tenantId);
  const snapshot = await deps.db.withTenant(tenantId, (client) => repo.findJobOrder(client, jobOrderId));
  if (!snapshot) throw errors.notFound('Tiket Bursa');
  assertBranchAccess(branchIds, snapshot.branch_id);
  if (snapshot.status !== 'open') throw errors.invalidTransition({ entity: 'job_order', status: snapshot.status, required_status: 'open' });
  if (new Date(snapshot.apply_deadline) <= new Date()) throw errors.invalidTransition({ entity: 'job_order', status: 'expired', required_status: 'open' });
  if (!snapshot.eligible_tutor_ids.includes(tutorId)) throw errors.forbidden('Tentor tidak termasuk daftar yang memenuhi syarat untuk tiket ini.');
  await getTutorProfile(deps, tutorId, { tenantId, requestId });
  const application = await deps.db.withTenant(tenantId, (client) => repo.findApplication(client, jobOrderId, tutorId));
  if (!application || application.status !== 'submitted') throw errors.conflict('Tentor harus memiliki lamaran aktif sebelum ditetapkan.');

  if (deps.internal) {
    const contract = await deps.internal.get('contract', `/internal/contracts/${snapshot.contract_id}`, { tenantId, requestId });
    if (contract && contract.schedule_type === 'fixed') {
      const schedule = Array.isArray(contract.schedule) ? contract.schedule : [];
      if (!schedule.length) throw errors.of('SERVICE_UNAVAILABLE', 'Pola jadwal kontrak fixed tidak tersedia.');
      const conflict = await internalService.checkConflicts(deps, {
        tenantId,
        input: {
          branch_id: contract.branch_id, room_id: contract.room_id, tutor_id: tutorId,
          student_ids: contract.student_ids || [], schedule, start_date: contract.start_date,
          sessions_count: Number(contract.quota_total), duration_min: Number(contract.session_duration_min),
          reference_point: contract.reference_point || undefined,
        },
      });
      if (!conflict.ok) throw errors.scheduleConflict({ conflicts: conflict.conflicts });
    }
  }

  return deps.db.withTenant(tenantId, async (client) => {
    const order = await repo.lockJobOrder(client, jobOrderId);
    if (!order) throw errors.notFound('Tiket Bursa');
    assertBranchAccess(branchIds, order.branch_id);
    if (new Date(order.apply_deadline) <= new Date()) throw errors.invalidTransition({ entity: 'job_order', status: 'expired', required_status: 'open' });
    assertTransition('job_order', order.status, 'filled');
    const selected = await repo.findApplication(client, jobOrderId, tutorId);
    if (!selected || selected.status !== 'submitted') throw errors.conflict('Lamaran tentor sudah tidak aktif.');
    assertTransition('job_application', selected.status, 'accepted');
    const filled = await repo.fillJobOrder(client, jobOrderId, tutorId);
    if (!filled) throw errors.invalidTransition({ entity: 'job_order', status: order.status, required_status: 'open' });
    await repo.acceptApplication(client, selected.id);
    const rejectedTutorIds = await repo.rejectOtherApplications(client, jobOrderId, tutorId);
    await enqueueEvent(client, {
      producer: 'scheduling', type: EVENTS.JOB_ORDER_FILLED, tenantId, requestId,
      data: { job_order_id: filled.id, code: filled.code, contract_id: filled.contract_id, tutor_id: tutorId, rejected_tutor_ids: rejectedTutorIds },
    });
    return filled;
  });
}

async function resolveApplyLink(deps, { tenantId, code }) {
  requireTenant(tenantId);
  const jobOrder = await deps.db.withTenant(tenantId, (client) => repo.findJobOrderByCode(client, code));
  if (!jobOrder) throw errors.notFound('Tautan lamaran');
  const status = jobOrder.status === 'filled' ? 'filled' : jobOrder.status === 'open' ? null : 'closed';
  const query = status ? `?status=${status}` : '';
  return `/job-orders/${encodeURIComponent(jobOrder.code)}${query}`;
}

module.exports = {
  publishJobOrder, listJobOrders, listApplications, getBroadcastText,
  listTutorJobOrders, applyToJobOrder, withdrawApplication, assignTutor, resolveApplyLink,
  distanceKm, decodeCursor, resolveTutorForUser,
};
