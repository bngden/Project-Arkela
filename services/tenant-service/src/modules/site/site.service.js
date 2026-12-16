'use strict';

const { AppError, errors } = require('@arkela/common');
const repo = require('./site.repository');

const MAINTENANCE_STATUSES = ['suspended', 'terminated'];

function createSiteService({ db }) {
  /** TNT-13 Konten publik. Tenant ditangguhkan/dihentikan -> mode pemeliharaan (tanpa konten). */
  async function getPublic(tenantId) {
    return db.withTenant(tenantId, async (client) => {
      const tenant = await repo.findTenantPublic(client, tenantId);
      if (!tenant) throw new AppError('TENANT_NOT_FOUND');
      const base = { name: tenant.name, slug: tenant.slug, city: tenant.city, brand_color: tenant.brand_color };
      if (MAINTENANCE_STATUSES.includes(tenant.status)) {
        return { ...base, maintenance: true, message: 'Situs sedang dalam pemeliharaan.' };
      }
      const site = (await repo.findSite(client, tenantId)) || {};
      return {
        ...base,
        maintenance: false,
        tagline: site.tagline ?? null,
        about: site.about ?? null,
        contact_phone: site.contact_phone ?? null,
        contact_email: site.contact_email ?? null,
        hero_image_key: site.hero_image_key ?? null,
        sections: site.sections ?? [],
      };
    });
  }

  /** TNT-14 */
  async function update({ tenantId, patch }) {
    return db.withTenant(tenantId, async (client) => {
      const tenant = await repo.findTenantPublic(client, tenantId);
      if (!tenant) throw errors.notFound('Lembaga');
      return repo.upsertSite(client, { tenantId, patch });
    });
  }

  return { getPublic, update };
}

module.exports = { createSiteService };
