'use strict';

/**
 * Akses data modul "internal" — Identity & Access Service.
 * Tabel identity tidak memakai RLS: setiap kueri WAJIB memfilter tenant_id secara eksplisit.
 */

async function findByTenantContact(client, { tenantId, email, phone }) {
  const { rows } = await client.query(
    `SELECT u.id, u.email, u.phone, u.full_name, u.status
       FROM users u
      WHERE u.tenant_id = $1
        AND (($2::text IS NOT NULL AND lower(u.email) = lower($2)) OR ($3::text IS NOT NULL AND u.phone = $3))
      ORDER BY u.created_at
      LIMIT 1`,
    [tenantId, email || null, phone || null],
  );
  return rows[0] || null;
}

async function findSystemRole(client, code) {
  const { rows } = await client.query('SELECT id FROM roles WHERE tenant_id IS NULL AND code = $1', [code]);
  return rows[0] || null;
}

async function insertUser(client, { id, tenantId, email, phone, fullName, status }) {
  const { rows } = await client.query(
    `INSERT INTO users (id, tenant_id, email, phone, full_name, status)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, email, phone, full_name, status`,
    [id, tenantId, email || null, phone || null, fullName, status],
  );
  return rows[0];
}

async function assignRole(client, userId, roleId) {
  await client.query('INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, roleId]);
}

module.exports = { findByTenantContact, findSystemRole, insertUser, assignRole };
