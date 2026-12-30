'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { familyPayload } = require('../src/modules/leads/family-payload');

const lead = {
  id: '0193a000-0000-7000-8000-000000000001', parent_name: 'Ibu Sari', phone: '6281200000009', email: null,
  student_name: 'Fajar', level_text: 'Kelas 9 SMP', subjects_text: 'Matematika', source: 'referral',
};

test('MDS-27 body konversi memakai nama field Master Data dan tidak mengirim null', () => {
  assert.deepEqual(familyPayload(lead), {
    lead_id: lead.id, name: 'Ibu Sari', primary_phone: '6281200000009', lead_source: 'referral',
    students: [{ full_name: 'Fajar', grade: 'Kelas 9 SMP' }],
  });
});

test('MDS-27 nama siswa kosong diberi nama sementara dan jenjang terlalu panjang tidak dikirim', () => {
  const body = familyPayload({ ...lead, student_name: null, email: 'sari@example.com', level_text: 'x'.repeat(30) });
  assert.deepEqual(body.students, [{ full_name: 'Anak Ibu Sari' }]);
  assert.equal(body.email, 'sari@example.com');
});
