'use strict';

const { ROLES } = require('@arkela/contracts');
const { AppError, errors, uuidv7 } = require('@arkela/common');
const repo = require('./internal.repository');
const { issueMagicLink } = require('../../magic-link');

const UNIQUE_VIOLATION = '23505';

function createInternalService({ db }) {
  /**
   * IDN-15 Buat akun dari service lain. Idempoten berdasarkan (tenant_id, email/phone):
   * bila akun sudah ada, akun itu dikembalikan (created=false) tanpa mengubah apa pun.
   * Owner dibuat berstatus 'invited' dan mendapat magic link aktivasi; peran lain langsung 'active'
   * (tentor masuk via OTP, orang tua/siswa via magic link yang diterbitkan IDN-07).
   */
  async function createUser({ tenantId, requestId, body }) {
    const lookup = { tenantId, email: body.email, phone: body.phone };
    const existing = await db.withTransaction((client) => repo.findByTenantContact(client, lookup));
    if (existing) return toResult(existing, false);

    try {
      return await db.withTransaction(async (client) => {
        const role = await repo.findSystemRole(client, body.role);
        if (!role) throw new AppError('INTERNAL_ERROR', `Peran bawaan "${body.role}" belum tersedia.`);
        const user = await repo.insertUser(client, {
          id: uuidv7(),
          tenantId,
          email: body.email,
          phone: body.phone,
          fullName: body.full_name,
          status: body.role === ROLES.OWNER ? 'invited' : 'active',
        });
        await repo.assignRole(client, user.id, role.id);
        if (body.role === ROLES.OWNER) await issueMagicLink(client, { user, tenantId, requestId });
        return toResult(user, true);
      });
    } catch (err) {
      // Permintaan paralel dengan kontak yang sama: kalah balapan = kembalikan akun pemenang.
      if (err.code === UNIQUE_VIOLATION) {
        const winner = await db.withTransaction((client) => repo.findByTenantContact(client, lookup));
        if (winner) return toResult(winner, false);
        throw errors.conflict('Email atau nomor sudah dipakai akun lain.');
      }
      throw err;
    }
  }

  return { createUser };
}

function toResult(user, created) {
  return { user_id: user.id, email: user.email, phone: user.phone, full_name: user.full_name, status: user.status, created };
}

module.exports = { createInternalService };
