'use strict';

const { EVENTS, ROLES } = require('@arkela/contracts');
const { AppError, enqueueEvent, errors, uuidv7 } = require('@arkela/common');
const repo = require('./users.repository');
const { issueMagicLink } = require('../../magic-link');

const UNIQUE_VIOLATION = '23505';

function createUsersService({ db, internal, revoker }) {
  /** Owner tidak dapat memodifikasi dirinya sendiri maupun Owner lain lewat endpoint kelola staf. */
  function assertManageable(target, actorUserId) {
    if (target.id === actorUserId) throw errors.forbidden('Anda tidak dapat mengubah akun Anda sendiri.');
    if (target.roles.includes(ROLES.OWNER)) throw errors.forbidden('Akun Owner tidak dapat diubah lewat endpoint ini.');
  }

  /** Cabang berada di database Tenant: validasi lewat klien internal (404 -> galat validasi). */
  async function assertBranchesExist(tenantId, requestId, branchIds) {
    await Promise.all(branchIds.map(async (id) => {
      try {
        await internal.get('tenant', `/internal/branches/${id}`, { tenantId, requestId });
      } catch (err) {
        if (err.code === 'NOT_FOUND') {
          throw errors.validation({ issues: [{ in: 'body', path: 'branch_ids', message: `Cabang ${id} tidak ditemukan.` }] });
        }
        throw err;
      }
    }));
  }

  /** IDN-09 */
  async function list(tenantId, { status, cursor, limit }) {
    return db.withTransaction(async (client) => {
      const rows = await repo.listStaff(client, { tenantId, status, cursor, limit });
      const data = rows.slice(0, limit);
      return { data, next_cursor: rows.length > limit ? data[data.length - 1].id : null };
    });
  }

  /** IDN-10 Undang staf: user invited + peran admin + izin + cabang + magic link aktivasi (event). */
  async function invite({ tenantId, requestId, body }) {
    if (body.branch_ids.length) await assertBranchesExist(tenantId, requestId, body.branch_ids);
    try {
      return await db.withTransaction(async (client) => {
        if (await repo.emailOrPhoneTaken(client, { tenantId, email: body.email, phone: body.phone })) {
          throw errors.conflict('Email atau nomor sudah dipakai akun lain.');
        }
        const role = await repo.findSystemRole(client, ROLES.ADMIN);
        if (!role) throw new AppError('INTERNAL_ERROR', 'Peran bawaan "admin" belum tersedia.');
        const user = await repo.insertUser(client, {
          id: uuidv7(), tenantId, email: body.email, phone: body.phone, fullName: body.full_name, status: 'invited',
        });
        await repo.assignRole(client, user.id, role.id);
        await repo.replacePermissions(client, user.id, body.permissions);
        await repo.replaceBranches(client, { userId: user.id, tenantId, branchIds: body.branch_ids });
        const { expiresAt } = await issueMagicLink(client, { user, tenantId, requestId });
        return {
          ...user, roles: [ROLES.ADMIN], permissions: body.permissions, branch_ids: body.branch_ids, activation_expires_at: expiresAt.toISOString(),
        };
      });
    } catch (err) {
      if (err.code === UNIQUE_VIOLATION) throw errors.conflict('Email atau nomor sudah dipakai akun lain.');
      throw err;
    }
  }

  /**
   * IDN-11 Ubah peran & izin. Token lama dicabut seketika: token_version naik di DB (transaksi),
   * lalu ditulis ke Redis setelah commit agar gateway menjawab TOKEN_REVOKED.
   */
  async function changeRoles({ tenantId, actorUserId, requestId, userId, body }) {
    const result = await db.withTransaction(async (client) => {
      const target = await repo.findStaffForUpdate(client, { tenantId, userId });
      if (!target) throw errors.notFound('Staf');
      assertManageable(target, actorUserId);
      if (target.status === 'deactivated') throw errors.conflict('Akun sudah dinonaktifkan.');
      const roleIds = [];
      for (const code of body.roles) {
        const role = await repo.findSystemRole(client, code);
        if (!role) throw new AppError('INTERNAL_ERROR', `Peran bawaan "${code}" belum tersedia.`);
        roleIds.push(role.id);
      }
      await repo.replaceRoles(client, userId, roleIds);
      await repo.replacePermissions(client, userId, body.permissions);
      const tokenVersion = await repo.bumpTokenVersion(client, userId);
      await enqueueEvent(client, {
        producer: 'identity', type: EVENTS.USER_ROLES_CHANGED, tenantId, requestId,
        data: { user_id: userId, roles: body.roles, token_version: tokenVersion },
      });
      return { user_id: userId, roles: body.roles, permissions: body.permissions, token_version: tokenVersion };
    });
    await revoker.publish([{ userId, tokenVersion: result.token_version }]);
    return result;
  }

  /** IDN-12 Ganti penugasan cabang; token_version naik agar klaim bids diperbarui. */
  async function changeBranches({ tenantId, actorUserId, requestId, userId, branchIds }) {
    if (branchIds.length) await assertBranchesExist(tenantId, requestId, branchIds);
    const result = await db.withTransaction(async (client) => {
      const target = await repo.findStaffForUpdate(client, { tenantId, userId });
      if (!target) throw errors.notFound('Staf');
      assertManageable(target, actorUserId);
      if (target.status === 'deactivated') throw errors.conflict('Akun sudah dinonaktifkan.');
      await repo.replaceBranches(client, { userId, tenantId, branchIds });
      const tokenVersion = await repo.bumpTokenVersion(client, userId);
      await enqueueEvent(client, {
        producer: 'identity', type: EVENTS.USER_ROLES_CHANGED, tenantId, requestId,
        data: { user_id: userId, roles: target.roles, token_version: tokenVersion },
      });
      return { user_id: userId, branch_ids: branchIds, token_version: tokenVersion };
    });
    await revoker.publish([{ userId, tokenVersion: result.token_version }]);
    return result;
  }

  /** IDN-13 Nonaktifkan akun: status, semua refresh token & magic link dicabut, token_version naik, event. */
  async function deactivate({ tenantId, actorUserId, requestId, userId }) {
    const result = await db.withTransaction(async (client) => {
      const target = await repo.findStaffForUpdate(client, { tenantId, userId });
      if (!target) throw errors.notFound('Staf');
      assertManageable(target, actorUserId);
      if (target.status === 'deactivated') return { user_id: userId, status: 'deactivated', token_version: target.token_version, changed: false };
      await repo.setStatus(client, { userId, status: 'deactivated' });
      await repo.revokeAllRefreshTokens(client, userId);
      await repo.revokeAllMagicLinks(client, userId);
      const tokenVersion = await repo.bumpTokenVersion(client, userId);
      await enqueueEvent(client, {
        producer: 'identity', type: EVENTS.USER_DEACTIVATED, tenantId, requestId,
        data: { user_id: userId, token_version: tokenVersion },
      });
      return { user_id: userId, status: 'deactivated', token_version: tokenVersion, changed: true };
    });
    if (result.changed) await revoker.publish([{ userId, tokenVersion: result.token_version }]);
    const { changed: _changed, ...body } = result;
    return body;
  }

  return { list, invite, changeRoles, changeBranches, deactivate };
}

module.exports = { createUsersService };
