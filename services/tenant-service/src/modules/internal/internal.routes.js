'use strict';

const { Router } = require('express');
const { SERVICE_SCOPES } = require('@arkela/contracts');
const { authenticate, requireService, requireTenant, validate, notImplemented } = require('@arkela/common');
const { createInternalController } = require('./internal.controller');
const { resolveQuery } = require('./internal.schemas');

/**
 * Rute modul "internal" — Tenant & Subscription Service.
 * TNT-16 SUDAH DIIMPLEMENTASIKAN di fondasi (dibutuhkan API Gateway).
 * Spesifikasi: task/03-tenant-service/02-api.md
 */
module.exports = function internalRoutes(deps) {
  const r = Router();
  const ctl = createInternalController({ db: deps.db });

  // TNT-16 — Resolusi host/slug -> tenant (SELESAI)
  r.get('/internal/tenants/resolve', authenticate(), requireService(SERVICE_SCOPES.TENANT_RESOLVE), validate({ query: resolveQuery }), ctl.resolveTenant);
  // TNT-17 — Daftar cabang tenant (laporan, Scheduling)
  r.get('/internal/branches', authenticate(), requireService(SERVICE_SCOPES.INTERNAL), requireTenant(), notImplemented('TNT-17'));
  // TNT-18 — Detail cabang: kode, koordinat, jam operasional
  r.get('/internal/branches/:id', authenticate(), requireService(SERVICE_SCOPES.INTERNAL), requireTenant(), notImplemented('TNT-18'));
  // TNT-19 — Kebijakan operasional efektif untuk service lain
  r.get('/internal/settings', authenticate(), requireService(SERVICE_SCOPES.INTERNAL), requireTenant(), notImplemented('TNT-19'));
  // TNT-20 — Batas paket & pemakaian (dipakai Master Data saat menambah tentor/siswa aktif)
  r.get('/internal/plan-limits', authenticate(), requireService(SERVICE_SCOPES.INTERNAL), requireTenant(), notImplemented('TNT-20'));
  return r;
};
