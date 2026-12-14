'use strict';

const repo = require('./reports.repository');
const { errors } = require('@arkela/common');

const { branchScope } = require('@arkela/common');
const sources = [
  ['tenant', 'branches'],
  ['scheduling', 'sessions'],
  ['attendance', 'attendance'],
  ['billing', 'revenue'],
  ['billing', 'quota'],
  ['payroll', 'payroll'],
];
exports.summary = async ({ internal, db }, req) => {
  const { branch_id: branch, period } = req.valid.query;
  const scope = branchScope(req);
  if (scope && !scope.includes(branch)) throw errors.forbidden('Pilih cabang yang diizinkan');
  const tenantId = req.tenantId;
  const query = '?period=' + period + (branch ? '&branch_id=' + branch : '');
  const results = await Promise.allSettled(
    sources.map(async ([target, key]) => {
      let timer;
      try {
        const response = await Promise.race([
          internal.get(target, (key === 'branches' ? '/internal/' : '/internal/stats/') + key + query, { tenantId, retries: 0 }),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(errors.of('UPSTREAM_TIMEOUT')), 3000);
          }),
        ]);
        const rows = response?.data ?? response;
        if (!Array.isArray(rows)) throw errors.of('SERVICE_UNAVAILABLE');
        return rows;
      } finally {
        clearTimeout(timer);
      }
    }),
  );
  const groups = new Map();
  const failed = new Set();
  results.forEach((result, i) => {
    const [target, key] = sources[i];
    if (result.status === 'rejected') {
      failed.add(target);
      return;
    }
    for (const row of result.value) {
      const id = row.branch_id || (key === 'branches' && row.id);
      if (!id || (branch && id !== branch)) continue;
      if (!groups.has(id)) groups.set(id, { branch_id: id });
      groups.get(id)[key] = row;
    }
  });
  const data = Array.from(groups.values());
  const incomplete_sources = [...failed];
  await db.withTenant(tenantId, (c) => repo.save(c, [tenantId, period, branch, JSON.stringify(data), incomplete_sources]));
  return { period, data, incomplete_sources };
};
