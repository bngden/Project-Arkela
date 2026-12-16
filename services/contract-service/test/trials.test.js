'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EVENTS, ROLES } = require('@arkela/contracts');
const { createTrial, evaluateTrial } = require('../src/modules/trials/trials.service');
const { createTrialSchema, evaluationSchema } = require('../src/modules/trials/trials.schemas');

const ids = {
  tenant: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  lead: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  branch: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  package: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  tutor: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  family: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
  student: '11111111-1111-4111-8111-111111111111',
  subject: '22222222-2222-4222-8222-222222222222',
  trial: '33333333-3333-4333-8333-333333333333',
};

const sourceLead = {
  id: ids.lead, status: 'contacted', branch_id: ids.branch, parent_name: 'Orang Tua',
  phone: '6281234567890', email: null, student_name: 'Siswa', level_text: 'SMA', subjects_text: 'Matematika',
};

function makeClient({ trial = null } = {}) {
  const queries = [];
  const client = {
    queries,
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      queries.push({ sql: normalized, params });
      if (normalized.startsWith('SELECT * FROM leads')) return { rows: [sourceLead] };
      if (normalized.startsWith('SELECT last_number FROM contract_code_sequences')) return { rows: [{ last_number: 7 }] };
      if (normalized.startsWith('INSERT INTO contracts')) return { rows: [{ id: params[0], code: params[3], status: 'active', is_trial: true, quota_total: 1 }] };
      if (normalized.startsWith('SELECT c.*, l.status AS lead_status')) return { rows: trial ? [trial] : [] };
      if (normalized.startsWith('SELECT id FROM trial_evaluations')) return { rows: [] };
      if (normalized.startsWith('SELECT student_id FROM contract_students')) return { rows: [{ student_id: ids.student }] };
      if (normalized.startsWith('INSERT INTO trial_evaluations')) return { rows: [{ id: params[0], contract_id: params[2], initial_ability: params[3] }] };
      if (normalized.startsWith('UPDATE leads SET status')) return { rows: [{ ...sourceLead, status: params[1] }] };
      return { rows: [] };
    },
  };
  return client;
}

test('CRM-05 memvalidasi trial dan menyimpan kontrak satu sesi serta event', async () => {
  const client = makeClient();
  const events = [];
  const calls = [];
  const deps = {
    db: { withTenant: (_tenantId, fn) => fn(client) },
    enqueueEvent: async (_client, event) => events.push(event),
    internal: {
      async get(service, path) {
        calls.push(`${service}:${path}`);
        if (service === 'tenant') return { branch: { id: ids.branch, code: 'JKS' } };
        if (path.includes('/packages/')) return { package: {
          id: ids.package, is_active: true, mode: 'branch', subject_ids: [ids.subject],
          session_duration_min: 60, price_per_session: 100000, tutor_fee_per_session: 50000,
          transport_fee: 0, transport_billing: 'none', registration_fee: 0,
        } };
        return { tutor: { id: ids.tutor, status: 'approved' } };
      },
      async post(service, path) {
        calls.push(`${service}:${path}`);
        if (service === 'masterdata') return { family_id: ids.family, student_ids: [ids.student] };
        return { ok: true, conflicts: [] };
      },
    },
  };
  const input = {
    lead_id: ids.lead, package_id: ids.package, subject_ids: [ids.subject], tutor_id: ids.tutor,
    mode: 'branch', room_id: '44444444-4444-4444-8444-444444444444', start_date: '2026-12-18',
    start_time: '16:00', end_time: '17:00',
  };

  assert.equal(createTrialSchema.safeParse(input).success, true);
  const result = await createTrial(deps, {
    tenantId: ids.tenant, requestId: 'req-trial', input, createdBy: ids.lead, branchIds: [ids.branch],
  });

  assert.equal(result.is_trial, true);
  assert.equal(result.quota_total, 1);
  assert.ok(calls.includes('scheduling:/internal/conflict-check'));
  assert.ok(client.queries.some(({ sql }) => sql.includes('FOR UPDATE')));
  assert.equal(events.length, 1);
  assert.equal(events[0].type, EVENTS.CONTRACT_CREATED);
  assert.equal(events[0].data.is_trial, true);
  assert.equal(events[0].data.quota_total, 1);
});

test('CRM-06 simpan evaluasi, mengubah status prospek, dan mengirim lead.converted', async () => {
  const trial = {
    id: ids.trial, lead_id: ids.lead, lead_status: 'trial', lead_family_id: ids.family,
    branch_id: ids.branch, tutor_id: ids.tutor, is_trial: true,
  };
  const client = makeClient({ trial });
  const events = [];
  const deps = {
    db: { withTenant: (_tenantId, fn) => fn(client) },
    enqueueEvent: async (_client, event) => events.push(event),
    internal: { get: async () => ({ tutor: { user_id: ids.lead } }) },
  };
  const input = {
    initial_ability: 4, main_needs: 'Perlu penguatan aljabar',
    recommended_frequency: 2, follow_up_status: 'converted',
  };

  assert.equal(evaluationSchema.safeParse(input).success, true);
  const result = await evaluateTrial(deps, {
    tenantId: ids.tenant, requestId: 'req-evaluation', trialId: ids.trial, input,
    actor: { userId: ids.lead, roles: [ROLES.TUTOR] }, branchIds: [ids.branch],
  });

  assert.equal(result.follow_up_status, 'converted');
  assert.equal(result.evaluation.initial_ability, 4);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, EVENTS.LEAD_CONVERTED);
  assert.deepEqual(events[0].data.student_ids, [ids.student]);
});

test('CRM-06 menolak evaluasi lost tanpa alasan', () => {
  assert.equal(evaluationSchema.safeParse({ initial_ability: 3, follow_up_status: 'lost' }).success, false);
});
