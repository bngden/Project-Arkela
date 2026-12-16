'use strict';

const { Router } = require('express');
const { ROLES, PERMISSIONS } = require('@arkela/contracts');
const { authenticate, requireRoles, requirePermission, requireTenant, validate } = require('@arkela/common');
const controller = require('./reports.controller');

/**
 * Rute modul "reports" — Notification & Reporting Service.
 * Spesifikasi tiap endpoint: task/10-notification-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./reports.schemas.js. Jangan ubah path.
 */
module.exports = function reportsRoutes(deps) {
  const r = Router();
  const schema = require('./reports.schemas');
  // NTF-05 — Laporan ringkasan operasional per cabang (agregasi)
  r.get(
    '/api/v1/reports/operational-summary',
    authenticate(),
    requireRoles(ROLES.OWNER, ROLES.ADMIN),
    requirePermission(PERMISSIONS.REPORTS_VIEW),
    requireTenant(),
    validate(schema.summary),
    controller.summary(deps),
  );
  // NTF-06 — Ekspor laporan XLSX/PDF (latar)
  r.post(
    '/api/v1/reports/exports',
    authenticate(),
    requireRoles(ROLES.OWNER, ROLES.ADMIN),
    requirePermission(PERMISSIONS.REPORTS_VIEW),
    requireTenant(),
    validate(schema.exportCreate),
    controller.exportCreate(deps),
  );
  // NTF-07 — Status & signed URL hasil ekspor
  r.get(
    '/api/v1/reports/exports/:id',
    authenticate(),
    requireRoles(ROLES.OWNER, ROLES.ADMIN),
    requireTenant(),
    validate(schema.exportGet),
    controller.exportGet(deps),
  );
  return r;
};
