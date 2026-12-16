'use strict';

const { EVENTS } = require('@arkela/contracts');
const { enqueueEvent, errors } = require('@arkela/common');
const repo = require('./settings.repository');
const { POLICY_DEFAULTS, POLICY_KEYS } = require('./settings.schemas');

function createSettingsService({ db }) {
  /** Nilai efektif: default global < kebijakan tenant < kebijakan cabang. */
  async function effectiveWithClient(client, { tenantId, branchId }) {
    const rows = await repo.listSettings(client, { tenantId, branchId });
    const out = { ...POLICY_DEFAULTS };
    for (const row of rows.filter((r) => !r.branch_id)) if (row.key in out) out[row.key] = row.value;
    for (const row of rows.filter((r) => r.branch_id)) if (row.key in out) out[row.key] = row.value;
    return out;
  }

  /** TNT-10 / TNT-19 */
  async function getEffective(tenantId, branchId = null) {
    return db.withTenant(tenantId, async (client) => {
      if (branchId && !(await repo.branchExists(client, { tenantId, branchId }))) throw errors.notFound('Cabang');
      return { branch_id: branchId, settings: await effectiveWithClient(client, { tenantId, branchId }) };
    });
  }

  /** TNT-11 Ubah kebijakan + terbitkan settings.updated dalam satu transaksi. */
  async function update({ tenantId, userId, requestId, branchId = null, settings }) {
    return db.withTenant(tenantId, async (client) => {
      if (branchId && !(await repo.branchExists(client, { tenantId, branchId }))) throw errors.notFound('Cabang');
      const keys = POLICY_KEYS.filter((k) => k in settings);
      for (const key of keys) await repo.upsertSetting(client, { tenantId, branchId, key, value: settings[key], userId });
      await enqueueEvent(client, {
        producer: 'tenant',
        type: EVENTS.SETTINGS_UPDATED,
        tenantId,
        requestId,
        data: { branch_id: branchId, keys },
      });
      return { branch_id: branchId, settings: await effectiveWithClient(client, { tenantId, branchId }) };
    });
  }

  /** TNT-12 Fitur aktif: override tenant > modul paket > default global (FR-SA-05). */
  async function features(tenantId) {
    return db.withTenant(tenantId, async (client) => {
      const [flags, overrides, plan] = await Promise.all([
        repo.listFlags(client),
        repo.listOverrides(client, tenantId),
        repo.findTenantPlan(client, tenantId),
      ]);
      const override = new Map(overrides.map((o) => [o.flag_code, o.enabled]));
      const modules = new Set((plan && plan.modules) || []);
      const data = flags.map((f) => {
        let enabled = f.default_enabled;
        let source = 'default';
        if (modules.has(f.code)) { enabled = true; source = 'plan'; }
        if (override.has(f.code)) { enabled = override.get(f.code); source = 'override'; }
        return { code: f.code, description: f.description, enabled, source };
      });
      return { features: data, enabled: data.filter((f) => f.enabled).map((f) => f.code) };
    });
  }

  return { getEffective, update, features };
}

module.exports = { createSettingsService };
