'use strict';

const { errors, enqueueEvent, uuidv7 } = require('@arkela/common');
const { EVENTS } = require('@arkela/contracts');
const repo = require('./job-orders.repository');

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
  if (response && Array.isArray(response.items)) return response.items;
  if (response && Array.isArray(response.tutors)) return response.tutors;
  return [];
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

module.exports = { publishJobOrder, listJobOrders, listApplications, getBroadcastText, distanceKm, decodeCursor };
