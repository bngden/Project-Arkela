'use strict';

const { AppError } = require('@arkela/common');
const repo = require('./internal.repository');
const branchesRepo = require('../branches/branches.repository');

function createInternalService({ db }) {
  /**
   * TNT-20 Batas paket & pemakaian. null = tidak terbatas.
   * Pemakaian tentor/siswa aktif ada di database Master Data, jadi pemanggil (Master Data)
   * membandingkan batas ini dengan hitungannya sendiri; di sini hanya pemakaian cabang.
   */
  async function planLimits(tenantId) {
    const limits = await repo.findPlanLimits(db, tenantId);
    if (!limits) throw new AppError('TENANT_NOT_FOUND');
    const branchesUsed = await db.withTenant(tenantId, (client) => branchesRepo.countActiveBranches(client, tenantId));
    return {
      plan_code: limits.plan_code,
      limits: {
        max_branches: limits.max_branches,
        max_active_tutors: limits.max_active_tutors,
        max_active_students: limits.max_active_students,
      },
      usage: { branches: branchesUsed },
    };
  }

  return { planLimits };
}

module.exports = { createInternalService };
