'use strict';

const { EVENTS } = require('@arkela/contracts');
const { AppError, enqueueEvent, errors, uuidv7 } = require('@arkela/common');
const repo = require('./branches.repository');

const UNIQUE_VIOLATION = '23505';

function createBranchesService({ db }) {
  /** TNT-06 / TNT-17 Daftar cabang. branchIds null = semua cabang (Owner / layanan internal). */
  async function list(tenantId, { branchIds = null, cursor, limit }) {
    return db.withTenant(tenantId, async (client) => {
      const rows = await repo.listBranches(client, { tenantId, branchIds, cursor, limit });
      const data = rows.slice(0, limit);
      return { data, next_cursor: rows.length > limit ? data[data.length - 1].id : null };
    });
  }

  /** TNT-18 Detail cabang. */
  async function get(tenantId, id) {
    return db.withTenant(tenantId, async (client) => {
      const branch = await repo.findBranch(client, { tenantId, id });
      if (!branch) throw errors.notFound('Cabang');
      return branch;
    });
  }

  /** TNT-07 Tambah cabang; batas paket (max_branches) dicek di bawah kunci baris tenant. */
  async function create({ tenantId, body }) {
    try {
      return await db.withTenant(tenantId, async (client) => {
        const limits = await repo.lockTenantLimits(client, tenantId);
        if (!limits) throw new AppError('TENANT_NOT_FOUND');
        if (limits.max_branches !== null) {
          const used = await repo.countActiveBranches(client, tenantId);
          if (used >= limits.max_branches) {
            throw new AppError('PLAN_LIMIT_REACHED', 'Batas jumlah cabang paket Anda tercapai.', { limit: 'max_branches', max: limits.max_branches, used });
          }
        }
        return repo.insertBranch(client, {
          id: uuidv7(),
          tenantId,
          code: body.code,
          name: body.name,
          address: body.address,
          latitude: body.latitude,
          longitude: body.longitude,
          openingHours: body.opening_hours,
        });
      });
    } catch (err) {
      if (err.code === UNIQUE_VIOLATION) throw errors.conflict(`Kode cabang "${body.code}" sudah dipakai.`);
      throw err;
    }
  }

  /** TNT-08 Ubah cabang + terbitkan branch.updated dalam transaksi yang sama. */
  async function update({ tenantId, requestId, id, patch }) {
    return db.withTenant(tenantId, async (client) => {
      const current = await repo.findBranchForUpdate(client, { tenantId, id });
      if (!current) throw errors.notFound('Cabang');
      // Mengaktifkan kembali cabang nonaktif tunduk pada batas paket yang sama dengan penambahan.
      if (patch.is_active === true && !current.is_active) {
        const limits = await repo.lockTenantLimits(client, tenantId);
        if (limits && limits.max_branches !== null && (await repo.countActiveBranches(client, tenantId)) >= limits.max_branches) {
          throw new AppError('PLAN_LIMIT_REACHED', 'Batas jumlah cabang paket Anda tercapai.', { limit: 'max_branches', max: limits.max_branches });
        }
      }
      const updated = await repo.updateBranch(client, { tenantId, id, patch });
      await enqueueEvent(client, {
        producer: 'tenant',
        type: EVENTS.BRANCH_UPDATED,
        tenantId,
        requestId,
        data: { branch_id: updated.id, code: updated.code, latitude: updated.latitude, longitude: updated.longitude },
      });
      return updated;
    });
  }

  /** TNT-09 Tambah ruangan ke cabang. */
  async function addRoom({ tenantId, branchId, body }) {
    try {
      return await db.withTenant(tenantId, async (client) => {
        const branch = await repo.findBranch(client, { tenantId, id: branchId });
        if (!branch) throw errors.notFound('Cabang');
        return repo.insertRoom(client, { id: uuidv7(), tenantId, branchId, name: body.name, capacity: body.capacity });
      });
    } catch (err) {
      if (err.code === UNIQUE_VIOLATION) throw errors.conflict(`Ruangan "${body.name}" sudah ada di cabang ini.`);
      throw err;
    }
  }

  async function listRooms({ tenantId, branchId }) {
    return db.withTenant(tenantId, async (client) => {
      const branch = await repo.findBranch(client, { tenantId, id: branchId });
      if (!branch) throw errors.notFound('Cabang');
      return repo.listRooms(client, { tenantId, branchId });
    });
  }

  return { list, get, create, update, addRoom, listRooms };
}

module.exports = { createBranchesService };
