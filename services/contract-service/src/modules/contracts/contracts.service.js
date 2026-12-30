'use strict';


/**
 * Logika bisnis modul "contracts" — CRM & Contract Service.
 * Aturan bisnis & transaksi: gunakan deps.db.withTenant(tenantId, async (client) => ...),
 * panggil repository dengan `client` yang sama, dan enqueueEvent(client, {...}) untuk event.
 * Validasi transisi status dengan assertTransition() dari @arkela/contracts.
 */
const { EVENTS, ROLES, assertTransition } = require('@arkela/contracts');
const { AppError, errors, uuidv7, enqueueEvent } = require('@arkela/common');
const repo = require('./contracts.repository');
const { familyPayload } = require('../leads/family-payload');

function requireTenant(tenantId) {
  if (!tenantId) throw errors.badRequest('Konteks tenant tidak ditemukan.');
}

function unwrap(value, key) {
  return value && value[key] ? value[key] : value;
}

function safeInteger(value, label, { positive = false } = {}) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < (positive ? 1 : 0)) {
    throw new AppError('SERVICE_UNAVAILABLE', `Nilai ${label} dari service tujuan tidak valid.`);
  }
  return number;
}

function decodeCursor(value) {
  if (!value) return null;
  try {
    const cursor = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cursor.id);
    if (!validId || typeof cursor.created_at !== 'string' || Number.isNaN(Date.parse(cursor.created_at))) throw new Error('cursor');
    return cursor;
  } catch {
    throw errors.badRequest('Cursor kontrak tidak valid.');
  }
}

function encodeCursor(contract) {
  return Buffer.from(JSON.stringify({ created_at: contract.created_at, id: contract.id })).toString('base64url');
}

function referencePoint(address) {
  if (!address) return null;
  const point = address.reference_point || address.location || address.point || address;
  const lat = point.lat ?? point.latitude;
  const lng = point.lng ?? point.longitude;
  if (lat === null || lat === undefined || lng === null || lng === undefined) return null;
  return Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))
    ? { lat: Number(lat), lng: Number(lng) }
    : null;
}

async function getFamilyDetails(deps, familyId, tenantId, requestId) {
  const response = await deps.internal.get(
    'masterdata', `/internal/families/${familyId}/contacts`, { tenantId, requestId },
  );
  const family = response && response.family
    ? { ...response.family, contacts: response.contacts || response.family.contacts }
    : response;
  if (!family || (family.id && family.id !== familyId) || (family.family_id && family.family_id !== familyId)) {
    throw errors.notFound('Keluarga');
  }
  return family;
}

async function getLeadContext(deps, { tenantId, requestId, input }) {
  const leadId = input.lead_id;
  const trial = input.trial_id
    ? await deps.db.withTenant(tenantId, (client) => repo.findTrial(client, input.trial_id))
    : null;
  if (input.trial_id && !trial) throw errors.notFound('Kontrak trial');
  if (trial && trial.family_id !== input.family_id) throw errors.badRequest('Keluarga tidak sesuai dengan kontrak trial.');
  if (trial && leadId && trial.lead_id !== leadId) throw errors.badRequest('Prospek tidak sesuai dengan kontrak trial.');

  const resolvedLeadId = leadId || (trial && trial.lead_id) || null;
  if (!resolvedLeadId) return { lead: null, trial, studentIds: null };

  const lead = await deps.db.withTenant(tenantId, (client) => repo.findLead(client, resolvedLeadId));
  if (!lead) throw errors.notFound('Prospek');
  if (lead.family_id && lead.family_id !== input.family_id) throw errors.badRequest('Keluarga tidak sesuai dengan prospek.');

  let studentIds = trial
    ? await deps.db.withTenant(tenantId, (client) => repo.getContractStudents(client, trial.id))
    : null;
  if (!studentIds) {
    const response = await deps.internal.post('masterdata', '/internal/families-with-students', familyPayload(lead), { tenantId, requestId });
    const family = response.family || response;
    const familyId = family.family_id || family.id;
    studentIds = response.student_ids || (response.students || family.students || []).map((student) => student.student_id || student.id);
    if (familyId !== input.family_id || !Array.isArray(studentIds) || studentIds.length === 0) {
      throw new AppError('SERVICE_UNAVAILABLE', 'Data keluarga dan siswa dari Master Data tidak sesuai.');
    }
  }
  if (studentIds.length !== input.student_ids.length || studentIds.some((id) => !input.student_ids.includes(id))) {
    throw errors.badRequest('Daftar siswa harus sama dengan siswa pada prospek atau trial.');
  }
  return { lead, trial, studentIds };
}

async function createContract(deps, { tenantId, requestId, input, createdBy, branchIds }) {
  requireTenant(tenantId);
  if (branchIds && !branchIds.includes(input.branch_id)) throw errors.forbidden('Kontrak berada di luar cakupan cabang Anda.');

  const [branchResponse, packageResponse, family, leadContext] = await Promise.all([
    deps.internal.get('tenant', `/internal/branches/${input.branch_id}`, { tenantId, requestId }),
    deps.internal.get('masterdata', `/internal/packages/${input.package_id}`, { tenantId, requestId }),
    getFamilyDetails(deps, input.family_id, tenantId, requestId),
    getLeadContext(deps, { tenantId, requestId, input }),
  ]);
  const branch = unwrap(branchResponse, 'branch');
  const learningPackage = unwrap(packageResponse, 'package');
  const branchCode = branch.code || branch.branch_code;
  if ((branch.id && branch.id !== input.branch_id) || !branchCode) throw new AppError('SERVICE_UNAVAILABLE', 'Data cabang dari Tenant Service tidak valid.');
  if (learningPackage.id && learningPackage.id !== input.package_id) throw new AppError('SERVICE_UNAVAILABLE', 'Data paket dari Master Data tidak valid.');
  if (learningPackage.is_active === false) throw errors.badRequest('Paket belajar sudah tidak aktif.');
  if (learningPackage.mode && learningPackage.mode !== input.mode) throw errors.badRequest('Mode kontrak tidak sesuai dengan mode paket.');
  if (family.family_id && family.family_id !== input.family_id) throw errors.badRequest('Keluarga tidak valid.');
  const familyStudentIds = Array.isArray(family.student_ids)
    ? family.student_ids
    : (Array.isArray(family.students) ? family.students.map((student) => student.student_id || student.id) : []);
  if (familyStudentIds.length === 0 && !leadContext.studentIds) {
    throw new AppError('SERVICE_UNAVAILABLE', 'Master Data belum menyediakan daftar siswa untuk memverifikasi kepemilikan keluarga.');
  }
  if (familyStudentIds.length > 0 && input.student_ids.some((id) => !familyStudentIds.includes(id))) {
    throw errors.badRequest('Siswa harus terdaftar pada keluarga kontrak.');
  }

  let tutor = null;
  if (input.tutor_id) {
    const response = await deps.internal.get('masterdata', `/internal/tutors/${input.tutor_id}`, { tenantId, requestId });
    tutor = unwrap(response, 'tutor');
    if ((tutor.id && tutor.id !== input.tutor_id) || tutor.status !== 'approved') {
      throw errors.badRequest('Tentor harus valid dan berstatus approved.');
    }
  }

  const packageSubjects = learningPackage.subject_ids || (learningPackage.subjects || []).map((subject) => subject.subject_id || subject.id);
  if (packageSubjects.length > 0 && input.subject_ids.some((id) => !packageSubjects.includes(id))) {
    throw errors.badRequest('Mata pelajaran kontrak tidak termasuk dalam paket.');
  }
  const packagePrice = safeInteger(learningPackage.price_per_session, 'price_per_session');
  const price = input.custom_price_per_session ?? packagePrice;
  if (price !== packagePrice && !input.custom_price_reason) {
    throw errors.validation({ custom_price_reason: 'Alasan wajib jika harga berbeda dari paket.' });
  }
  const quota = safeInteger(learningPackage.quota_sessions, 'quota_sessions');
  const duration = safeInteger(learningPackage.session_duration_min, 'session_duration_min', { positive: true });
  const tutorFee = safeInteger(learningPackage.tutor_fee_per_session, 'tutor_fee_per_session');
  const transportFee = input.mode === 'online' ? 0 : safeInteger(learningPackage.transport_fee || 0, 'transport_fee');

  let point = null;
  if (input.family_address_id) {
    const response = await deps.internal.get(
      'masterdata', `/internal/family-addresses/${input.family_address_id}`, { tenantId, requestId },
    );
    const address = unwrap(response, 'address');
    if (address.family_id && address.family_id !== input.family_id) throw errors.badRequest('Alamat tidak dimiliki keluarga kontrak.');
    point = referencePoint(address);
  }
  if (input.mode === 'branch' && Array.isArray(branch.rooms)
      && !branch.rooms.some((room) => (room.id || room.room_id) === input.room_id)) {
    throw errors.badRequest('Ruangan tidak terdaftar pada cabang yang dipilih.');
  }

  const tutorId = input.tutor_id || null;
  const status = !tutorId ? 'open' : (input.schedule_type === 'tentative' ? 'tentative' : 'active');
  if (input.schedule.length > 0) {
    const conflict = await deps.internal.post('scheduling', '/internal/conflict-check', {
      branch_id: input.branch_id,
      room_id: input.room_id || null,
      tutor_id: tutorId,
      student_ids: input.student_ids,
      schedule: input.schedule,
      start_date: input.start_date,
      sessions_count: quota,
      duration_min: duration,
    }, { tenantId, requestId });
    if (conflict.ok !== true) throw errors.scheduleConflict(conflict.conflicts || []);
  }

  const contractId = uuidv7();
  const branchDate = new Date(`${input.start_date}T00:00:00Z`);
  const eventData = {
    contract_id: contractId,
    code: null,
    branch_id: input.branch_id,
    branch_code: branchCode,
    family_id: input.family_id,
    student_ids: input.student_ids,
    subject_ids: input.subject_ids,
    package_id: input.package_id,
    tutor_id: tutorId,
    mode: input.mode,
    is_trial: false,
    family_address_id: input.family_address_id || null,
    room_id: input.room_id || null,
    meeting_url: input.meeting_url || null,
    reference_point: point,
    session_duration_min: duration,
    quota_total: quota,
    price_per_session: price,
    tutor_fee_per_session: tutorFee,
    transport_fee: transportFee,
    transport_billing: learningPackage.transport_billing || 'none',
    registration_fee: safeInteger(learningPackage.registration_fee || 0, 'registration_fee'),
    schedule_type: input.schedule_type,
    schedule: input.schedule,
    schedule_preference: input.schedule_preference || null,
    start_date: input.start_date,
    status,
  };

  return deps.db.withTenant(tenantId, async (client) => {
    let currentLead = null;
    if (leadContext.lead) {
      currentLead = await repo.findLead(client, leadContext.lead.id, { forUpdate: true });
      if (!currentLead) throw errors.notFound('Prospek');
      if (currentLead.status !== 'converted') assertTransition('lead', currentLead.status, 'converted');
    }
    const code = await repo.nextContractCode(client, tenantId, branchCode, branchDate);
    eventData.code = code;
    const contract = await repo.insertContract(client, {
      id: contractId, tenant_id: tenantId, branch_id: input.branch_id, code,
      lead_id: leadContext.lead ? leadContext.lead.id : null, family_id: input.family_id,
      package_id: input.package_id, tutor_id: tutorId, mode: input.mode,
      family_address_id: input.family_address_id || null, room_id: input.room_id || null,
      meeting_url: input.meeting_url || null, session_duration_min: duration,
      price_per_session: price, tutor_fee_per_session: tutorFee, transport_fee: transportFee,
      transport_billing: eventData.transport_billing, registration_fee: eventData.registration_fee,
      quota_total: quota, schedule_type: input.schedule_type, schedule: input.schedule,
      schedule_preference: input.schedule_preference || null, status, start_date: input.start_date,
      end_date: input.end_date || null,
      custom_price_reason: price !== packagePrice ? input.custom_price_reason : null,
      created_by: createdBy,
    });
    await repo.insertContractStudents(client, contractId, tenantId, input.student_ids);
    await repo.insertContractSubjects(client, contractId, tenantId, input.subject_ids);
    await repo.insertStatusHistory(client, {
      id: uuidv7(), tenantId, contractId, fromStatus: null, toStatus: status,
      reason: 'Kontrak dibuat.', changedBy: createdBy,
    });
    if (currentLead && currentLead.status !== 'converted') {
      await repo.updateLeadToConverted(client, currentLead.id, input.family_id);
      await repo.insertLeadStatusActivity(client, {
        id: uuidv7(), leadId: currentLead.id, fromStatus: currentLead.status,
        toStatus: 'converted', createdBy,
      });
      const studentIds = leadContext.studentIds || input.student_ids;
      await (deps.enqueueEvent || enqueueEvent)(client, {
        producer: 'contract', type: EVENTS.LEAD_CONVERTED, tenantId, requestId,
        data: { lead_id: currentLead.id, family_id: input.family_id, student_ids: studentIds },
      });
    }
    await (deps.enqueueEvent || enqueueEvent)(client, {
      producer: 'contract', type: EVENTS.CONTRACT_CREATED, tenantId, requestId, data: eventData,
    });
    return { id: contract.id, code: contract.code, status: contract.status };
  });
}

async function listContracts(deps, { tenantId, filters, branchIds }) {
  requireTenant(tenantId);
  const cursor = decodeCursor(filters.cursor);
  return deps.db.withTenant(tenantId, async (client) => {
    const rows = await repo.listContracts(client, {
      status: filters.status, branchId: filters.branch_id, tutorId: filters.tutor_id,
      branchIds, cursor, limit: filters.limit,
    });
    const hasMore = rows.length > filters.limit;
    const items = hasMore ? rows.slice(0, filters.limit) : rows;
    return { items, next_cursor: hasMore ? encodeCursor(items[items.length - 1]) : null };
  });
}

async function getContractDetails(deps, { tenantId, requestId, id, actor, branchIds }) {
  requireTenant(tenantId);
  const detail = await deps.db.withTenant(tenantId, async (client) => {
    const contract = await repo.getContract(client, id);
    if (!contract) throw errors.notFound('Kontrak');
    if (!actor.roles.includes(ROLES.PARENT) && branchIds && !branchIds.includes(contract.branch_id)) {
      throw errors.forbidden('Kontrak berada di luar cakupan cabang Anda.');
    }
    const [students, subjects, histories, evaluation] = await Promise.all([
      repo.getContractStudents(client, id), repo.getContractSubjects(client, id),
      repo.getContractHistories(client, id), repo.getTrialEvaluation(client, id),
    ]);
    return { ...contract, student_ids: students, subject_ids: subjects, status_history: histories, trial_evaluation: evaluation };
  });
  const familyContacts = await deps.internal.get(
    'masterdata', `/internal/families/${detail.family_id}/contacts`, { tenantId, requestId },
  );
  const family = unwrap(familyContacts, 'family');
  if (actor.roles.includes(ROLES.PARENT)) {
    const parentIds = [family.parent_user_id, ...(family.contacts || []).map((contact) => contact.user_id)].filter(Boolean);
    if (!parentIds.includes(actor.userId)) throw errors.forbidden('Kontrak bukan milik keluarga Anda.');
  }
  // Honor tentor adalah data internal bimbel; hanya Owner/Admin yang menerimanya.
  if (!actor.roles.some((role) => role === ROLES.OWNER || role === ROLES.ADMIN)) delete detail.tutor_fee_per_session;
  return { ...detail, family };
}

async function updateContract(deps, { tenantId, requestId, id, input, branchIds }) {
  requireTenant(tenantId);
  const snapshot = await deps.db.withTenant(tenantId, (client) => repo.getContract(client, id));
  if (!snapshot) throw errors.notFound('Kontrak');
  if (branchIds && !branchIds.includes(snapshot.branch_id)) throw errors.forbidden('Kontrak berada di luar cakupan cabang Anda.');
  if (['completed', 'cancelled'].includes(snapshot.status)) throw errors.invalidTransition({ from: snapshot.status, to: 'updated' });
  if (input.tutor_id && input.tutor_id !== snapshot.tutor_id) {
    const response = await deps.internal.get('masterdata', `/internal/tutors/${input.tutor_id}`, { tenantId, requestId });
    const tutor = unwrap(response, 'tutor');
    if ((tutor.id && tutor.id !== input.tutor_id) || tutor.status !== 'approved') {
      throw errors.badRequest('Tentor baru harus valid dan berstatus approved.');
    }
  }
  return deps.db.withTenant(tenantId, async (client) => {
    const current = await repo.getContract(client, id, { forUpdate: true });
    if (!current) throw errors.notFound('Kontrak');
    if (branchIds && !branchIds.includes(current.branch_id)) throw errors.forbidden('Kontrak berada di luar cakupan cabang Anda.');
    if (['completed', 'cancelled'].includes(current.status)) throw errors.invalidTransition({ from: current.status, to: 'updated' });

    const changes = {};
    if (input.tutor_id && input.tutor_id !== current.tutor_id) {
      changes.tutor_id = input.tutor_id;
    }
    if (input.price_per_session !== undefined && input.price_per_session !== Number(current.price_per_session)) {
      changes.price_per_session = input.price_per_session;
      changes.custom_price_reason = input.reason;
    }
    if (Object.keys(changes).length === 0) throw errors.badRequest('Tidak ada perubahan pada kontrak.');

    const updated = await repo.updateContract(client, id, changes);
    await (deps.enqueueEvent || enqueueEvent)(client, {
      producer: 'contract', type: EVENTS.CONTRACT_UPDATED, tenantId, requestId,
      data: {
        contract_id: id,
        changes: { ...changes, reason: input.reason },
        effective_from: changes.tutor_id ? input.effective_from : null,
      },
    });
    return updated;
  });
}

async function cancelContract(deps, { tenantId, requestId, id, reason, changedBy, branchIds }) {
  requireTenant(tenantId);
  return deps.db.withTenant(tenantId, async (client) => {
    const current = await repo.getContract(client, id, { forUpdate: true });
    if (!current) throw errors.notFound('Kontrak');
    if (branchIds && !branchIds.includes(current.branch_id)) throw errors.forbidden('Kontrak berada di luar cakupan cabang Anda.');
    assertTransition('contract', current.status, 'cancelled');
    const cancelled = await repo.cancelContract(client, id, reason);
    await repo.insertStatusHistory(client, {
      id: uuidv7(), tenantId, contractId: id, fromStatus: current.status,
      toStatus: 'cancelled', reason, changedBy,
    });
    await (deps.enqueueEvent || enqueueEvent)(client, {
      producer: 'contract', type: EVENTS.CONTRACT_CANCELLED, tenantId, requestId,
      data: { contract_id: id, reason },
    });
    await (deps.enqueueEvent || enqueueEvent)(client, {
      producer: 'contract', type: EVENTS.CONTRACT_STATUS_CHANGED, tenantId, requestId,
      data: { contract_id: id, from: current.status, to: 'cancelled' },
    });
    return cancelled;
  });
}

module.exports = { createContract, listContracts, getContractDetails, updateContract, cancelContract };
