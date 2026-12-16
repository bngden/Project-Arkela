'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { nextContractCode } = require('../src/modules/contracts/contracts.repository');

test('nextContractCode mengunci sequence dan memformat kode YYMM berurutan', async () => {
  const statements = [];
  const client = {
    async query(sql, params) {
      statements.push({ sql, params });
      if (sql.includes('SELECT last_number')) return { rows: [{ last_number: 41 }] };
      return { rows: [] };
    },
  };

  const code = await nextContractCode(client, 'tenant-1', 'JKS', '2026-12-14');

  assert.equal(code, 'JKS-2612-0042');
  assert.match(statements[1].sql, /FOR UPDATE/);
  assert.deepEqual(statements[0].params, ['tenant-1', 'JKS', '2612']);
  assert.equal(statements[2].params[3], 42);
});
