'use strict';

/**
 * REGISTRY SERVICE — sumber kebenaran tunggal.
 * Nama, folder, port, database, dan pengguna DB setiap service HANYA boleh
 * didefinisikan di sini. Jangan menulis port atau nama database secara manual
 * di tempat lain; selalu ambil dari registry ini.
 */
const SERVICES = Object.freeze({
  identity: {
    key: 'identity',
    name: 'Identity & Access Service',
    folder: 'identity-service',
    packageName: '@arkela/identity-service',
    port: 3001,
    database: 'identity_db',
    dbUser: 'identity_svc',
    taskFolder: '02-identity-service',
    codePrefix: 'IDN',
  },
  tenant: {
    key: 'tenant',
    name: 'Tenant & Subscription Service',
    folder: 'tenant-service',
    packageName: '@arkela/tenant-service',
    port: 3002,
    database: 'tenant_db',
    dbUser: 'tenant_svc',
    taskFolder: '03-tenant-service',
    codePrefix: 'TNT',
  },
  masterdata: {
    key: 'masterdata',
    name: 'User & Master Data Service',
    folder: 'masterdata-service',
    packageName: '@arkela/masterdata-service',
    port: 3003,
    database: 'masterdata_db',
    dbUser: 'masterdata_svc',
    taskFolder: '04-masterdata-service',
    codePrefix: 'MDS',
  },
  contract: {
    key: 'contract',
    name: 'CRM & Contract Service',
    folder: 'contract-service',
    packageName: '@arkela/contract-service',
    port: 3004,
    database: 'contract_db',
    dbUser: 'contract_svc',
    taskFolder: '05-contract-service',
    codePrefix: 'CRM',
  },
  scheduling: {
    key: 'scheduling',
    name: 'Scheduling Service',
    folder: 'scheduling-service',
    packageName: '@arkela/scheduling-service',
    port: 3005,
    database: 'scheduling_db',
    dbUser: 'scheduling_svc',
    taskFolder: '06-scheduling-service',
    codePrefix: 'SCH',
  },
  attendance: {
    key: 'attendance',
    name: 'Attendance & Session Service',
    folder: 'attendance-service',
    packageName: '@arkela/attendance-service',
    port: 3006,
    database: 'attendance_db',
    dbUser: 'attendance_svc',
    taskFolder: '07-attendance-service',
    codePrefix: 'ATT',
  },
  billing: {
    key: 'billing',
    name: 'Billing & Payment Service',
    folder: 'billing-service',
    packageName: '@arkela/billing-service',
    port: 3007,
    database: 'billing_db',
    dbUser: 'billing_svc',
    taskFolder: '08-billing-service',
    codePrefix: 'BIL',
  },
  payroll: {
    key: 'payroll',
    name: 'Payroll Service',
    folder: 'payroll-service',
    packageName: '@arkela/payroll-service',
    port: 3008,
    database: 'payroll_db',
    dbUser: 'payroll_svc',
    taskFolder: '09-payroll-service',
    codePrefix: 'PAY',
  },
  notification: {
    key: 'notification',
    name: 'Notification & Reporting Service',
    folder: 'notification-service',
    packageName: '@arkela/notification-service',
    port: 3009,
    database: 'notification_db',
    dbUser: 'notification_svc',
    taskFolder: '10-notification-service',
    codePrefix: 'NTF',
  },
});

/** API Gateway adalah infrastruktur, BUKAN salah satu dari 9 service inti. */
const GATEWAY = Object.freeze({ key: 'gateway', name: 'API Gateway', folder: 'gateway', port: 8080, taskFolder: '01-api-gateway', codePrefix: 'GW' });

const SERVICE_KEYS = Object.freeze(Object.keys(SERVICES));

function getService(key) {
  const svc = SERVICES[key];
  if (!svc) throw new Error(`Service tidak dikenal: "${key}". Pilihan: ${SERVICE_KEYS.join(', ')}`);
  return svc;
}

/** Nama variabel env untuk URL service, contoh: SCHEDULING_SERVICE_URL */
function serviceUrlEnv(key) {
  return `${key.toUpperCase()}_SERVICE_URL`;
}

module.exports = { SERVICES, GATEWAY, SERVICE_KEYS, getService, serviceUrlEnv };
