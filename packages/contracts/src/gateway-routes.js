'use strict';

/**
 * TABEL ROUTING API GATEWAY (dokumen arsitektur Tabel 4.2).
 * Dievaluasi BERURUTAN dari atas; aturan yang lebih spesifik ditaruh lebih dulu.
 *
 * pattern : path dengan parameter ":id" dan akhiran "/*" untuk prefiks.
 * service : key service tujuan (lihat services.js).
 * access  : 'public'   -> tanpa token (tetap rate limit)
 *           'tenant'   -> wajib JWT pengguna tenant, tid harus sama dengan tenant host
 *           'platform' -> wajib JWT super_admin (Konsol Platform)
 *           'any'      -> wajib JWT (pengguna tenant atau super_admin)
 * Path /internal/* TIDAK PERNAH diteruskan dari luar.
 */
const GATEWAY_ROUTES = Object.freeze([
  // ---- Identity & Access
  { pattern: '/.well-known/jwks.json', service: 'identity', access: 'public' },
  { pattern: '/api/v1/auth/login', service: 'identity', access: 'public' },
  { pattern: '/api/v1/auth/otp/*', service: 'identity', access: 'public' },
  { pattern: '/api/v1/auth/magic-link/*', service: 'identity', access: 'public' },
  { pattern: '/api/v1/auth/refresh', service: 'identity', access: 'public' },
  { pattern: '/api/v1/auth/*', service: 'identity', access: 'any' },
  { pattern: '/api/v1/me/features', service: 'tenant', access: 'tenant' },
  { pattern: '/api/v1/me', service: 'identity', access: 'any' },
  { pattern: '/api/v1/users/*', service: 'identity', access: 'tenant' },
  { pattern: '/api/v1/users', service: 'identity', access: 'tenant' },

  // ---- Tenant & Subscription
  { pattern: '/platform/api/v1/*', service: 'tenant', access: 'platform' },
  { pattern: '/public/v1/site', service: 'tenant', access: 'public' },
  { pattern: '/api/v1/branches/*', service: 'tenant', access: 'tenant' },
  { pattern: '/api/v1/branches', service: 'tenant', access: 'tenant' },
  { pattern: '/api/v1/settings/*', service: 'tenant', access: 'tenant' },
  { pattern: '/api/v1/settings', service: 'tenant', access: 'tenant' },
  { pattern: '/api/v1/subscription/*', service: 'tenant', access: 'tenant' },
  { pattern: '/api/v1/site/*', service: 'tenant', access: 'tenant' },

  // ---- Attendance & Session (lebih spesifik dari /api/v1/sessions/*)
  { pattern: '/api/v1/sessions/:id/check-in', service: 'attendance', access: 'tenant' },
  { pattern: '/api/v1/sessions/:id/check-out', service: 'attendance', access: 'tenant' },
  { pattern: '/api/v1/sessions/:id/report', service: 'attendance', access: 'tenant' },
  { pattern: '/api/v1/attendances/*', service: 'attendance', access: 'tenant' },
  { pattern: '/api/v1/families/me/reports', service: 'attendance', access: 'tenant' },

  // ---- User & Master Data
  { pattern: '/api/v1/tutors/*', service: 'masterdata', access: 'tenant' },
  { pattern: '/api/v1/tutors', service: 'masterdata', access: 'tenant' },
  { pattern: '/api/v1/tutor/profile', service: 'masterdata', access: 'tenant' },
  { pattern: '/api/v1/families/*', service: 'masterdata', access: 'tenant' },
  { pattern: '/api/v1/families', service: 'masterdata', access: 'tenant' },
  { pattern: '/api/v1/students/*', service: 'masterdata', access: 'tenant' },
  { pattern: '/api/v1/students', service: 'masterdata', access: 'tenant' },
  { pattern: '/api/v1/packages/*', service: 'masterdata', access: 'tenant' },
  { pattern: '/api/v1/packages', service: 'masterdata', access: 'tenant' },
  { pattern: '/api/v1/levels', service: 'masterdata', access: 'tenant' },
  { pattern: '/api/v1/subjects', service: 'masterdata', access: 'tenant' },
  { pattern: '/api/v1/topics', service: 'masterdata', access: 'tenant' },
  { pattern: '/api/v1/holidays/*', service: 'masterdata', access: 'tenant' },
  { pattern: '/api/v1/holidays', service: 'masterdata', access: 'tenant' },
  { pattern: '/api/v1/imports/*', service: 'masterdata', access: 'tenant' },
  { pattern: '/api/v1/imports', service: 'masterdata', access: 'tenant' },
  { pattern: '/public/v1/packages', service: 'masterdata', access: 'public' },

  // ---- Scheduling (sebelum /api/v1/contracts/* milik CRM & Contract)
  { pattern: '/api/v1/contracts/:id/job-order', service: 'scheduling', access: 'tenant' },
  { pattern: '/api/v1/contracts/:id/schedule/*', service: 'scheduling', access: 'tenant' },
  { pattern: '/api/v1/job-orders/*', service: 'scheduling', access: 'tenant' },
  { pattern: '/api/v1/job-orders', service: 'scheduling', access: 'tenant' },
  { pattern: '/api/v1/tutor/job-orders', service: 'scheduling', access: 'tenant' },
  { pattern: '/api/v1/tutor/sessions', service: 'scheduling', access: 'tenant' },
  { pattern: '/api/v1/sessions/*', service: 'scheduling', access: 'tenant' },
  { pattern: '/api/v1/sessions', service: 'scheduling', access: 'tenant' },
  { pattern: '/api/v1/reschedule-requests/*', service: 'scheduling', access: 'tenant' },
  { pattern: '/api/v1/reschedule-requests', service: 'scheduling', access: 'tenant' },
  { pattern: '/j/:code', service: 'scheduling', access: 'public' },

  // ---- CRM & Contract
  { pattern: '/public/v1/leads', service: 'contract', access: 'public' },
  { pattern: '/api/v1/leads/*', service: 'contract', access: 'tenant' },
  { pattern: '/api/v1/leads', service: 'contract', access: 'tenant' },
  { pattern: '/api/v1/trials/*', service: 'contract', access: 'tenant' },
  { pattern: '/api/v1/trials', service: 'contract', access: 'tenant' },
  { pattern: '/api/v1/contracts/*', service: 'contract', access: 'tenant' },
  { pattern: '/api/v1/contracts', service: 'contract', access: 'tenant' },

  // ---- Billing & Payment
  { pattern: '/api/v1/webhooks/midtrans', service: 'billing', access: 'public' },
  { pattern: '/pay/*', service: 'billing', access: 'public' },
  { pattern: '/api/v1/invoices/*', service: 'billing', access: 'tenant' },
  { pattern: '/api/v1/invoices', service: 'billing', access: 'tenant' },
  { pattern: '/api/v1/quota/*', service: 'billing', access: 'tenant' },
  { pattern: '/api/v1/quota', service: 'billing', access: 'tenant' },

  // ---- Payroll
  { pattern: '/api/v1/payroll-periods/*', service: 'payroll', access: 'tenant' },
  { pattern: '/api/v1/payroll-periods', service: 'payroll', access: 'tenant' },
  { pattern: '/api/v1/payrolls/*', service: 'payroll', access: 'tenant' },
  { pattern: '/api/v1/tutor/earnings', service: 'payroll', access: 'tenant' },
  { pattern: '/api/v1/tutor/payslips/*', service: 'payroll', access: 'tenant' },

  // ---- Notification & Reporting
  { pattern: '/api/v1/webhooks/whatsapp', service: 'notification', access: 'public' },
  { pattern: '/api/v1/notifications/*', service: 'notification', access: 'any' },
  { pattern: '/api/v1/notifications', service: 'notification', access: 'any' },
  { pattern: '/api/v1/broadcasts/*', service: 'notification', access: 'tenant' },
  { pattern: '/api/v1/broadcasts', service: 'notification', access: 'tenant' },
  { pattern: '/api/v1/reports/*', service: 'notification', access: 'tenant' },
  { pattern: '/api/v1/tickets/*', service: 'notification', access: 'tenant' },
  { pattern: '/api/v1/tickets', service: 'notification', access: 'tenant' },
]);

function compile(pattern) {
  const prefix = pattern.endsWith('/*');
  const base = prefix ? pattern.slice(0, -2) : pattern;
  const body = base
    .split('/')
    .map((seg) => (seg.startsWith(':') ? '[^/]+' : seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('/');
  return new RegExp(prefix ? `^${body}(?:/.*)?$` : `^${body}/?$`);
}

const COMPILED = GATEWAY_ROUTES.map((r) => ({ ...r, regex: compile(r.pattern) }));

/** Cari aturan routing untuk sebuah path (tanpa query string). null bila tidak ada. */
function matchGatewayRoute(path) {
  if (path.startsWith('/internal')) return null;
  return COMPILED.find((r) => r.regex.test(path)) || null;
}

module.exports = { GATEWAY_ROUTES, matchGatewayRoute };
