'use strict';

/** Peran bawaan sesuai SRS Arkela Tabel 2.2 / 3.3. */
const ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',
  OWNER: 'owner',
  ADMIN: 'admin', // Admin / Manajer
  TUTOR: 'tutor',
  PARENT: 'parent',
  STUDENT: 'student',
});

/**
 * Izin tambahan yang diberikan Owner kepada Admin/Manajer
 * (tanda bintang pada matriks RBAC SRS Tabel 3.3).
 */
const PERMISSIONS = Object.freeze({
  FINANCE_MANAGE: 'finance:manage', // invoice, pembayaran, payroll draf
  REPORTS_VIEW: 'reports:view', // laporan keuangan & operasional
  ROOMS_MANAGE: 'rooms:manage', // kelola ruangan cabang
});

/** Scope untuk token layanan internal (service-to-service). */
const SERVICE_SCOPES = Object.freeze({
  INTERNAL: 'internal:call', // memanggil endpoint /internal/* layanan lain
  REPORTS_READ: 'reports:read', // membaca /internal/stats/*
  TENANT_RESOLVE: 'tenants:resolve', // dipakai gateway
});

const TOKEN_TYPES = Object.freeze({ USER: 'user', SERVICE: 'service' });

/** Kelompok peran yang sering dipakai di route. */
const STAFF = Object.freeze([ROLES.OWNER, ROLES.ADMIN]);
const TENANT_USERS = Object.freeze([ROLES.OWNER, ROLES.ADMIN, ROLES.TUTOR, ROLES.PARENT, ROLES.STUDENT]);

module.exports = { ROLES, PERMISSIONS, SERVICE_SCOPES, TOKEN_TYPES, STAFF, TENANT_USERS };
