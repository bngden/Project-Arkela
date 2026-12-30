'use strict';

const { EVENTS, ROLES, assertTransition } = require('@arkela/contracts');
const { AppError, errors, uuidv7, enqueueEvent } = require('@arkela/common');
const contractsRepo = require('../contracts/contracts.repository');
const repo = require('./trials.repository');
const { familyPayload } = require('../leads/family-payload');

function requireTenant(tenantId) {
  if (!tenantId) throw errors.badRequest('Konteks tenant tidak ditemukan.');
}

function unwrap(value, key) {
  return value && value[key] ? value[key] : value;
}

function safeMoney(value, field) {
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new AppError('SERVICE_UNAVAILABLE', `Nilai ${field} dari Master Data tidak valid.`);
  }
  return amount;
}

function positiveInteger(value, field) {
  const number = safeMoney(value, field);
  if (number < 1) throw new AppError('SERVICE_UNAVAILABLE', `Nilai ${field} dari Master Data tidak valid.`);
  return number;
}

function parseFamily(response) {
  const family = response.family || response;
  const familyId = family.family_id || family.id;
  const students = response.students || family.students || [];
  const studentIds = response.student_ids || students.map((student) => student.student_id || student.id);
  if (!familyId || !Array.isArray(studentIds) || studentIds.length === 0) {
    throw new AppError('SERVICE_UNAVAILABLE', 'Master Data tidak mengembalikan keluarga dan siswa prospek.');
  }
  return { familyId, studentIds };
}

function getReferencePoint(address) {
  const point = address.reference_point || address.location || address.point || address;
  const lat = point.lat ?? point.latitude;
  const lng = point.lng ?? point.longitude;
  return lat !== null && lat !== undefined && lng !== null && lng !== undefined
    && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))
    ? { lat: Number(lat), lng: Number(lng) }
    : null;
}

async function createTrial(deps, { tenantId, requestId, input, createdBy, branchIds }) {
  requireTenant(tenantId);
  const lead = await deps.db.withTenant(tenantId, (client) => repo.findLead(client, input.lead_id));
  if (!lead) throw errors.notFound('Prospek');
  if (branchIds && !branchIds.includes(input.branch_id || lead.branch_id)) {
    throw errors.forbidden('Trial harus berada di cabang yang menjadi cakupan Anda.');
  }
  assertTransition('lead', lead.status, 'trial');

  const branchId = input.branch_id || lead.branch_id;
  if (!branchId) throw errors.validation({ branch_id: 'Cabang wajib ditentukan untuk trial.' });
  if (lead.branch_id && lead.branch_id !== branchId) {
    throw errors.badRequest('Cabang trial harus sama dengan cabang prospek.');
  }

  const [branchResponse, packageResponse, tutorResponse] = await Promise.all([
    deps.internal.get('tenant', `/internal/branches/${branchId}`, { tenantId, requestId }),
    deps.internal.get('masterdata', `/internal/packages/${input.package_id}`, { tenantId, requestId }),
    deps.internal.get('masterdata', `/internal/tutors/${input.tutor_id}`, { tenantId, requestId }),
  ]);
  const branch = unwrap(branchResponse, 'branch');
  const learningPackage = unwrap(packageResponse, 'package');
  const tutor = unwrap(tutorResponse, 'tutor');
  const branchCode = branch.code || branch.branch_code;
  if ((branch.id && branch.id !== branchId) || !branchCode) {
    throw new AppError('SERVICE_UNAVAILABLE', 'Data cabang dari Tenant Service tidak valid.');
  }
  if (learningPackage.id && learningPackage.id !== input.package_id) {
    throw new AppError('SERVICE_UNAVAILABLE', 'Data paket dari Master Data tidak valid.');
  }
  if (learningPackage.is_active === false) throw errors.badRequest('Paket belajar sudah tidak aktif.');
  if (learningPackage.mode && learningPackage.mode !== input.mode) {
    throw errors.badRequest('Mode trial tidak sesuai dengan mode paket.');
  }
  if (tutor.id && tutor.id !== input.tutor_id) throw new AppError('SERVICE_UNAVAILABLE', 'Data tentor dari Master Data tidak valid.');
  if (tutor.status !== 'approved') throw errors.badRequest('Tentor harus berstatus approved untuk dijadwalkan.');

  const familyResponse = await deps.internal.post('masterdata', '/internal/families-with-students', familyPayload(lead), { tenantId, requestId });
  const { familyId, studentIds } = parseFamily(familyResponse);
  const packageSubjects = learningPackage.subject_ids || (learningPackage.subjects || []).map((subject) => subject.subject_id || subject.id);
  const subjectIds = input.subject_ids || packageSubjects;
  if (subjectIds.length === 0) throw errors.validation({ subject_ids: 'Paket atau request harus menyediakan minimal satu mata pelajaran.' });
  if (packageSubjects.length > 0 && subjectIds.some((id) => !packageSubjects.includes(id))) {
    throw errors.badRequest('Mata pelajaran trial tidak termasuk dalam paket yang dipilih.');
  }
  if (Array.isArray(branch.rooms) && !branch.rooms.some((room) => (room.id || room.room_id) === input.room_id) && input.mode === 'branch') {
    throw errors.badRequest('Ruangan tidak terdaftar pada cabang yang dipilih.');
  }

  let referencePoint = null;
  if (input.mode === 'home_visit') {
    const addressResponse = await deps.internal.get(
      'masterdata', `/internal/family-addresses/${input.family_address_id}`, { tenantId, requestId },
    );
    const address = unwrap(addressResponse, 'address');
    if (address.family_id && address.family_id !== familyId) throw errors.badRequest('Alamat tidak dimiliki keluarga prospek.');
    referencePoint = getReferencePoint(address);
  }

  const schedule = [{
    weekday: new Date(`${input.start_date}T00:00:00Z`).getUTCDay(),
    start_time: input.start_time,
    end_time: input.end_time,
  }];
  const conflict = await deps.internal.post('scheduling', '/internal/conflict-check', {
    branch_id: branchId,
    room_id: input.room_id || null,
    tutor_id: input.tutor_id,
    student_ids: studentIds,
    schedule,
    start_date: input.start_date,
    sessions_count: 1,
    duration_min: positiveInteger(learningPackage.session_duration_min, 'session_duration_min'),
  }, { tenantId, requestId });
  if (conflict.ok !== true) throw errors.scheduleConflict(conflict.conflicts || []);

  const contractId = uuidv7();
  const codeDate = new Date(`${input.start_date}T00:00:00Z`);
  const packageMode = input.mode;
  const transportFee = packageMode === 'online' ? 0 : safeMoney(learningPackage.transport_fee || 0, 'transport_fee');
  const eventData = {
    contract_id: contractId,
    code: null,
    branch_id: branchId,
    branch_code: branchCode,
    family_id: familyId,
    student_ids: studentIds,
    subject_ids: subjectIds,
    package_id: input.package_id,
    tutor_id: input.tutor_id,
    mode: input.mode,
    is_trial: true,
    family_address_id: input.family_address_id || null,
    room_id: input.room_id || null,
    meeting_url: input.meeting_url || null,
    reference_point: referencePoint,
    session_duration_min: positiveInteger(learningPackage.session_duration_min, 'session_duration_min'),
    quota_total: 1,
    price_per_session: safeMoney(learningPackage.price_per_session, 'price_per_session'),
    tutor_fee_per_session: safeMoney(learningPackage.tutor_fee_per_session, 'tutor_fee_per_session'),
    transport_fee: transportFee,
    transport_billing: learningPackage.transport_billing || 'none',
    registration_fee: safeMoney(learningPackage.registration_fee || 0, 'registration_fee'),
    schedule_type: 'fixed',
    schedule,
    schedule_preference: null,
    start_date: input.start_date,
    status: 'active',
  };

  return deps.db.withTenant(tenantId, async (client) => {
    const currentLead = await repo.findLead(client, lead.id, { forUpdate: true });
    if (!currentLead) throw errors.notFound('Prospek');
    assertTransition('lead', currentLead.status, 'trial');
    const code = await contractsRepo.nextContractCode(client, tenantId, branchCode, codeDate);
    eventData.code = code;
    const contract = await repo.insertTrialContract(client, {
      id: contractId,
      tenant_id: tenantId,
      branch_id: branchId,
      code,
      lead_id: lead.id,
      family_id: familyId,
      package_id: input.package_id,
      tutor_id: input.tutor_id,
      mode: input.mode,
      family_address_id: input.family_address_id || null,
      room_id: input.room_id || null,
      meeting_url: input.meeting_url || null,
      session_duration_min: eventData.session_duration_min,
      price_per_session: eventData.price_per_session,
      tutor_fee_per_session: eventData.tutor_fee_per_session,
      transport_fee: transportFee,
      transport_billing: eventData.transport_billing,
      registration_fee: eventData.registration_fee,
      schedule,
      start_date: input.start_date,
      created_by: createdBy,
    });
    await repo.insertContractStudents(client, contractId, tenantId, studentIds);
    await repo.insertContractSubjects(client, contractId, tenantId, subjectIds);
    const updatedLead = await repo.updateLeadForTrial(client, lead.id, familyId);
    if (!updatedLead) throw errors.notFound('Prospek');
    await repo.insertLeadTrialActivity(client, { id: uuidv7(), leadId: lead.id, contractCode: code, createdBy });
    await repo.insertStatusHistory(client, {
      id: uuidv7(), tenantId, contractId, toStatus: contract.status, changedBy: createdBy,
    });
    await (deps.enqueueEvent || enqueueEvent)(client, {
      producer: 'contract', type: EVENTS.CONTRACT_CREATED, tenantId, requestId, data: eventData,
    });
    return { id: contract.id, code: contract.code, status: contract.status, is_trial: contract.is_trial, quota_total: contract.quota_total };
  });
}

async function evaluateTrial(deps, { tenantId, requestId, trialId, input, actor, branchIds }) {
  requireTenant(tenantId);
  const trial = await deps.db.withTenant(tenantId, (client) => repo.findTrial(client, trialId));
  if (!trial) throw errors.notFound('Kontrak trial');
  if (branchIds && !branchIds.includes(trial.branch_id)) throw errors.forbidden('Trial berada di luar cakupan cabang Anda.');

  if (actor.roles.includes(ROLES.TUTOR)) {
    const tutorResponse = await deps.internal.get(
      'masterdata', `/internal/tutors/${trial.tutor_id}`, { tenantId, requestId },
    );
    const tutor = unwrap(tutorResponse, 'tutor');
    if (tutor.user_id !== actor.userId) throw errors.forbidden('Evaluasi hanya dapat diisi tentor yang ditugaskan.');
  }
  if (input.recommended_package_id) {
    const packageResponse = await deps.internal.get(
      'masterdata', `/internal/packages/${input.recommended_package_id}`, { tenantId, requestId },
    );
    const recommendedPackage = unwrap(packageResponse, 'package');
    if (recommendedPackage.is_active === false) throw errors.badRequest('Paket rekomendasi sudah tidak aktif.');
  }

  return deps.db.withTenant(tenantId, async (client) => {
    const currentTrial = await repo.findTrial(client, trialId, { forUpdate: true });
    if (!currentTrial) throw errors.notFound('Kontrak trial');
    if (await repo.findEvaluation(client, trialId)) throw errors.conflict('Evaluasi trial sudah pernah disimpan.');
    assertTransition('lead', currentTrial.lead_status, input.follow_up_status);

    const evaluation = await repo.insertEvaluation(client, {
      id: uuidv7(), tenant_id: tenantId, contract_id: trialId,
      initial_ability: input.initial_ability, main_needs: input.main_needs || null,
      recommended_package_id: input.recommended_package_id || null,
      recommended_frequency: input.recommended_frequency ?? null, created_by: actor.userId,
    });
    await repo.updateLeadAfterEvaluation(client, currentTrial.lead_id, input.follow_up_status, input.lost_reason || null);
    await repo.insertLeadStatusActivity(client, {
      id: uuidv7(), leadId: currentTrial.lead_id, from: currentTrial.lead_status,
      to: input.follow_up_status, createdBy: actor.userId,
    });

    if (input.follow_up_status === 'converted') {
      if (!currentTrial.lead_family_id) throw errors.badRequest('Keluarga prospek belum terbentuk.');
      const studentIds = await repo.getTrialStudentIds(client, trialId);
      await (deps.enqueueEvent || enqueueEvent)(client, {
        producer: 'contract', type: EVENTS.LEAD_CONVERTED, tenantId, requestId,
        data: { lead_id: currentTrial.lead_id, family_id: currentTrial.lead_family_id, student_ids: studentIds },
      });
    }
    return { evaluation, follow_up_status: input.follow_up_status };
  });
}

async function listTrials(deps, { tenantId, branchIds }) {
  requireTenant(tenantId);
  return { items: await deps.db.withTenant(tenantId, (client) => repo.listTrials(client, { branchIds })) };
}

module.exports = { createTrial, evaluateTrial, listTrials };
