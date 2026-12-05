'use strict';

const { Router } = require('express');
const { ROLES, PERMISSIONS } = require('@arkela/contracts');
const { tenantFromGateway, authenticate, requireRoles, requirePermission, requireTenant, idempotent, notImplemented } = require('@arkela/common');
// const controller = require('./payments.controller');

/**
 * Rute modul "payments" — Billing & Payment Service.
 * Spesifikasi tiap endpoint: task/08-billing-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./payments.schemas.js. Jangan ubah path.
 */
module.exports = function paymentsRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // BIL-07 — Catat & verifikasi transfer manual
  r.post('/api/v1/invoices/:id/payments', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requirePermission(PERMISSIONS.FINANCE_MANAGE), requireTenant(), idempotent(), notImplemented('BIL-07'));
  // BIL-08 — Buat transaksi Midtrans Snap (Fase 2)
  r.post('/api/v1/invoices/:id/payment-intents', authenticate(), requireRoles(ROLES.PARENT), requireTenant(), idempotent(), notImplemented('BIL-08'));
  // BIL-09 — Halaman/redirect pembayaran dari tautan WhatsApp
  r.get('/pay/:token', tenantFromGateway(), notImplemented('BIL-09'));
  // BIL-10 — Notifikasi HTTP Midtrans
  r.post('/api/v1/webhooks/midtrans', notImplemented('BIL-10'));
  return r;
};
