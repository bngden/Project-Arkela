'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EVENTS } = require('@arkela/contracts');
const service = require('../src/modules/contracts/contracts.service');
const { createContractSchema, cancelContractSchema } = require('../src/modules/contracts/contracts.schemas');

const ids = {
  tenant: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  branch: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  family: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  package: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  tutor: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  nextTutor: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
  student: '11111111-1111-4111-8111-111111111111',
  subject: '22222222-2222-4222-8222-222222222222',
  contract: '33333333-3333-4333-8333-333333333333',
  room: '44444444-4444-4444-8444-444444444444',
};

const baseContract = {
  id: ids.contract, tenant_id: ids.tenant, branch_id: ids.branch, code: 'JKS-2612-0008',
  family_id: ids.family, package_id: ids.package, tutor_id: ids.tutor, status: 'active',
  mode: 'branch', room_id: ids.room, is_trial: false, price_per_session: '100000',
  created_at: '2026-12-14T08:00:00.000Z',
};

function makeClient({ contract = baseContract, listRows = [] } = {}) {
  const queries = [];
  return {
    queries,
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      queries.push({ sql: normalized, params });
      if (normalized.startsWith('SELECT last_number FROM contract_code_sequences')) return { rows: [{ last_number: 7 }] };
      if (normalized.startsWith('INSERT INTO contracts')) return { rows: [{ ...contract, id: params[0], code: params[3], status: 'active' }] };
      if (normalized.startsWith('SELECT * FROM contracts WHERE id =')) return { rows: contract ? [contract] : [] };
      if (normalized.startsWith('SELECT * FROM contracts') && normalized.includes('LIMIT')) return { rows: listRows };
      if (normalized.startsWith('SELECT student_id FROM contract_students')) return { rows: [{ student_id: ids.student }] };
      if (normalized.startsWith('SELECT subject_id FROM contract_subjects')) return { rows: [{ subject_id: ids.subject }] };
      if (normalized.startsWith('SELECT * FROM contract_status_histories')) return { rows: [{ id: 'history-1', to_status: 'active' }] };
      if (normalized.startsWith('SELECT * FROM trial_evaluations')) return { rows: [] };
      if (normalized.startsWith('UPDATE contracts SET status =')) return { rows: [{ ...contract, status: 'cancelled', cancel_reason: params[1] }] };
      if (normalized.startsWith('UPDATE contracts SET')) return { rows: [{ ...contract, tutor_id: ids.nextTutor, price_per_session: 120000 }] };
      return { rows: [] };
    },
  };
}

function makeDeps(client, events = []) {
  return {
    db: { withTenant: (_tenantId, fn) => fn(client) },
    enqueueEvent: async (_client, event) => events.push(event),
    internal: {
      async get(target, path) {
        if (target === 'tenant') return { branch: { id: ids.branch, code: 'JKS' } };
        if (path.includes('/packages/')) return { package: {
          id: ids.package, is_active: true, mode: 'branch', subject_ids: [ids.subject],
          quota_sessions: 8, session_duration_min: 90, price_per_session: 100000,
          tutor_fee_per_session: 60000, transport_fee: 0, transport_billing: 'none', registration_fee: 0,
        } };
        if (path.includes('/tutors/')) {
          const tutorId = path.endsWith(ids.tutor) ? ids.tutor : ids.nextTutor;
          return { tutor: { id: tutorId, status: 'approved' } };
        }
        return { family: { id: ids.family, student_ids: [ids.student], contacts: [] } };
      },
      async post(_target, path) {
        if (path.includes('conflict-check')) return { ok: true, conflicts: [] };
        throw new Error(`Unexpected internal POST ${path}`);
      },
    },
  };
}

function contractInput() {
  return {
    branch_id: ids.branch, family_id: ids.family, student_ids: [ids.student],
    package_id: ids.package, subject_ids: [ids.subject], tutor_id: ids.tutor,
    mode: 'branch', room_id: ids.room, schedule_type: 'fixed',
    schedule: [{ weekday: 1, start_time: '16:00', end_time: '17:30' }],
    start_date: '2026-12-14',
  };
}

test('CRM-07 membuat kontrak dengan snapshot paket, kode, relasi, dan event', async () => {
  const client = makeClient();
  const events = [];
  const input = contractInput();
  assert.equal(createContractSchema.safeParse(input).success, true);

  const result = await service.createContract(makeDeps(client, events), {
    tenantId: ids.tenant, requestId: 'req-contract', input,
    createdBy: ids.tutor, branchIds: [ids.branch],
  });

  assert.equal(result.code, 'JKS-2612-0008');
  assert.equal(result.status, 'active');
  assert.ok(client.queries.some(({ sql }) => sql.includes('FOR UPDATE')));
  assert.equal(events.length, 1);
  assert.equal(events[0].type, EVENTS.CONTRACT_CREATED);
  assert.equal(events[0].data.quota_total, 8);
  assert.equal(events[0].data.price_per_session, 100000);
});

test('CRM-08 menerapkan filter akses cabang dan meneruskan cursor', async () => {
  const rows = [baseContract, { ...baseContract, id: '55555555-5555-4555-8555-555555555555' }, { ...baseContract, id: '66666666-6666-4666-8666-666666666666' }];
  const client = makeClient({ listRows: rows });
  const result = await service.listContracts(makeDeps(client), {
    tenantId: ids.tenant,
    filters: { status: 'active', branch_id: ids.branch, tutor_id: ids.tutor, limit: 2 },
    branchIds: [ids.branch],
  });

  assert.equal(result.items.length, 2);
  assert.ok(result.next_cursor);
  assert.match(client.queries[0].sql, /ANY\(\$4::uuid\[\]\)/);
});

test('CRM-09 mengembalikan relasi dan riwayat kontrak', async () => {
  const result = await service.getContractDetails(makeDeps(makeClient()), {
    tenantId: ids.tenant, requestId: 'req-detail', id: ids.contract,
    actor: { roles: ['admin'], userId: ids.tutor }, branchIds: [ids.branch],
  });

  assert.deepEqual(result.student_ids, [ids.student]);
  assert.deepEqual(result.subject_ids, [ids.subject]);
  assert.equal(result.status_history.length, 1);
  assert.equal(result.family.id, ids.family);
});

test('CRM-10 memverifikasi tentor, menyimpan perubahan, dan menerbitkan contract.updated', async () => {
  const client = makeClient();
  const events = [];
  const result = await service.updateContract(makeDeps(client, events), {
    tenantId: ids.tenant, requestId: 'req-update', id: ids.contract,
    input: { tutor_id: ids.nextTutor, price_per_session: 120000, reason: 'Penyesuaian paket', effective_from: '2026-12-20' },
    changedBy: ids.tutor, branchIds: [ids.branch],
  });

  assert.equal(result.tutor_id, ids.nextTutor);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, EVENTS.CONTRACT_UPDATED);
  assert.equal(events[0].data.effective_from, '2026-12-20');
  assert.equal(events[0].data.changes.reason, 'Penyesuaian paket');
});

test('CRM-11 membatalkan kontrak, merekam alasan, dan menerbitkan dua event status', async () => {
  const client = makeClient();
  const events = [];
  const result = await service.cancelContract(makeDeps(client, events), {
    tenantId: ids.tenant, requestId: 'req-cancel', id: ids.contract,
    reason: 'Keluarga membatalkan', changedBy: ids.tutor, branchIds: [ids.branch],
  });

  assert.equal(result.status, 'cancelled');
  assert.equal(result.cancel_reason, 'Keluarga membatalkan');
  assert.deepEqual(events.map((event) => event.type), [EVENTS.CONTRACT_CANCELLED, EVENTS.CONTRACT_STATUS_CHANGED]);
});

test('CRM-07 menolak siswa yang tidak terdaftar dalam keluarga', async () => {
  const client = makeClient();
  const deps = makeDeps(client);
  deps.internal.get = async (target, path) => {
    if (target === 'tenant') return { branch: { id: ids.branch, code: 'JKS' } };
    if (path.includes('/packages/')) return { package: {
      id: ids.package, is_active: true, mode: 'branch', subject_ids: [ids.subject],
      quota_sessions: 8, session_duration_min: 90, price_per_session: 100000,
      tutor_fee_per_session: 60000, transport_fee: 0, transport_billing: 'none', registration_fee: 0,
    } };
    if (path.includes('/tutors/')) return { tutor: { id: ids.tutor, status: 'approved' } };
    return { family: { id: ids.family, student_ids: [ids.student] } };
  };
  const input = { ...contractInput(), student_ids: ['55555555-5555-4555-8555-555555555555'] };

  await assert.rejects(
    service.createContract(deps, { tenantId: ids.tenant, input, createdBy: ids.tutor, branchIds: [ids.branch] }),
    (error) => error.code === 'BAD_REQUEST',
  );
  assert.equal(client.queries.some(({ sql }) => sql.startsWith('INSERT INTO contracts')), false);
});

test('CRM-07 gagal-aman bila Master Data tidak menyediakan daftar siswa keluarga', async () => {
  const client = makeClient();
  const deps = makeDeps(client);
  const get = deps.internal.get;
  deps.internal.get = async (target, path, options) => {
    if (target === 'masterdata' && path.includes('/families/')) return { family: { id: ids.family } };
    return get(target, path, options);
  };

  await assert.rejects(
    service.createContract(deps, {
      tenantId: ids.tenant, input: contractInput(), createdBy: ids.tutor, branchIds: [ids.branch],
    }),
    (error) => error.code === 'SERVICE_UNAVAILABLE',
  );
  assert.equal(client.queries.some(({ sql }) => sql.startsWith('INSERT INTO contracts')), false);
});

test('CRM-09 menolak akses Orang Tua bila keluarga bukan pemiliknya', async () => {
  await assert.rejects(
    service.getContractDetails(makeDeps(makeClient()), {
      tenantId: ids.tenant, id: ids.contract,
      actor: { roles: ['parent'], userId: ids.nextTutor }, branchIds: [],
    }),
    (error) => error.code === 'FORBIDDEN',
  );
});

test('CRM-09 honor tentor hanya dikirim ke Owner/Admin, bukan Orang Tua', async () => {
  const contract = { ...baseContract, tutor_fee_per_session: '60000' };
  const deps = makeDeps(makeClient({ contract }));
  const get = deps.internal.get;
  deps.internal.get = async (target, path) => (path.includes('/families/')
    ? { family: { id: ids.family, parent_user_id: ids.nextTutor, contacts: [] } }
    : get(target, path));
  const read = (roles) => service.getContractDetails(deps, {
    tenantId: ids.tenant, id: ids.contract, actor: { roles, userId: ids.nextTutor }, branchIds: [ids.branch],
  });

  assert.equal('tutor_fee_per_session' in await read(['parent']), false);
  for (const role of ['owner', 'admin']) assert.equal((await read([role])).tutor_fee_per_session, '60000');
});

test('CRM-11 menolak pembatalan kontrak completed', async () => {
  const client = makeClient({ contract: { ...baseContract, status: 'completed' } });
  const events = [];
  await assert.rejects(
    service.cancelContract(makeDeps(client, events), {
      tenantId: ids.tenant, id: ids.contract, reason: 'Terlambat', changedBy: ids.tutor, branchIds: [ids.branch],
    }),
    (error) => error.code === 'INVALID_STATE_TRANSITION',
  );
  assert.equal(events.length, 0);
});

test('skema menolak harga kustom tanpa alasan dan pembatalan tanpa alasan', () => {
  assert.equal(createContractSchema.safeParse({ ...contractInput(), custom_price_per_session: 80000 }).success, false);
  assert.equal(cancelContractSchema.safeParse({}).success, false);
});
