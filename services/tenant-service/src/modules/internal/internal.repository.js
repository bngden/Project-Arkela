'use strict';

/** Akses data untuk endpoint internal Tenant & Subscription. Tabel tenants tidak memakai RLS. */

async function findTenantBySlug(db, slug) {
  const { rows } = await db.query('SELECT id, slug, status, timezone, name FROM tenants WHERE slug = $1', [slug]);
  return rows[0] || null;
}

async function findTenantByDomain(db, host) {
  const { rows } = await db.query(
    `SELECT t.id, t.slug, t.status, t.timezone, t.name
       FROM tenant_domains d JOIN tenants t ON t.id = d.tenant_id
      WHERE d.domain = lower($1) AND d.verified_at IS NOT NULL`,
    [host],
  );
  return rows[0] || null;
}

module.exports = { findTenantBySlug, findTenantByDomain };
