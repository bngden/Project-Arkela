'use strict';

const { z } = require('zod');

/**
 * KATALOG EVENT — sumber kebenaran tunggal untuk nama event, penerbit,
 * pelanggan, dan skema payload. Jangan menulis string nama event secara
 * langsung di dalam service; selalu pakai konstanta EVENTS.
 *
 * Exchange: "arkela.events" (topic). Routing key = nama event.
 * Queue tiap service: "<serviceKey>.events" (lihat SUBSCRIPTIONS).
 */
const EXCHANGE = 'arkela.events';
const DEAD_LETTER_EXCHANGE = 'arkela.dlx';
const DEAD_LETTER_QUEUE = 'arkela.dlq';

const EVENTS = Object.freeze({
  // Identity & Access
  USER_ROLES_CHANGED: 'user.roles_changed',
  USER_DEACTIVATED: 'user.deactivated',
  AUTH_OTP_REQUESTED: 'auth.otp_requested',
  AUTH_MAGIC_LINK_ISSUED: 'auth.magic_link_issued',
  // Tenant & Subscription
  TENANT_CREATED: 'tenant.created',
  TENANT_STATUS_CHANGED: 'tenant.status_changed',
  BRANCH_UPDATED: 'branch.updated',
  SETTINGS_UPDATED: 'settings.updated',
  // User & Master Data
  TUTOR_STATUS_CHANGED: 'tutor.status_changed',
  STUDENT_CREATED: 'student.created',
  PACKAGE_UPDATED: 'package.updated',
  // CRM & Contract
  LEAD_CONVERTED: 'lead.converted',
  CONTRACT_CREATED: 'contract.created',
  CONTRACT_UPDATED: 'contract.updated',
  CONTRACT_CANCELLED: 'contract.cancelled',
  CONTRACT_STATUS_CHANGED: 'contract.status_changed',
  // Scheduling
  JOB_ORDER_OPENED: 'job_order.opened',
  JOB_ORDER_FILLED: 'job_order.filled',
  SCHEDULE_CONFIRMED: 'schedule.confirmed',
  SESSION_GENERATED: 'session.generated',
  SESSION_RESCHEDULED: 'session.rescheduled',
  SESSION_CANCELLED: 'session.cancelled',
  // Attendance & Session
  SESSION_CHECKED_IN: 'session.checked_in',
  SESSION_CHECKED_OUT: 'session.checked_out',
  SESSION_REPORTED: 'session.reported',
  SESSION_NO_SHOW: 'session.no_show',
  ATTENDANCE_DISPUTED: 'attendance.disputed',
  ATTENDANCE_RESOLVED: 'attendance.resolved',
  // Billing & Payment
  INVOICE_ISSUED: 'invoice.issued',
  INVOICE_OVERDUE: 'invoice.overdue',
  INVOICE_PAID: 'invoice.paid',
  PAYMENT_RECEIVED: 'payment.received',
  QUOTA_CRITICAL: 'quota.critical',
  QUOTA_EXHAUSTED: 'quota.exhausted',
  // Payroll
  PAYROLL_APPROVED: 'payroll.approved',
  PAYROLL_TRANSFERRED: 'payroll.transferred',
  // Notification & Reporting
  MESSAGE_FAILED: 'message.failed',
  REPORT_GENERATED: 'report.generated',
});

const uuid = z.string().uuid();
const isoDate = z.string().datetime({ offset: true });
const money = z.number().int().nonnegative();
const MODE = z.enum(['home_visit', 'branch', 'online']);
const STUDENT_ATTENDANCE = z.enum(['present', 'sick', 'permitted', 'absent']);

/** Skema payload `data` per event. Field tambahan diizinkan (passthrough). */
const DATA_SCHEMAS = {
  [EVENTS.USER_ROLES_CHANGED]: z.object({ user_id: uuid, roles: z.array(z.string()), token_version: z.number().int() }),
  [EVENTS.USER_DEACTIVATED]: z.object({ user_id: uuid, token_version: z.number().int() }),
  [EVENTS.AUTH_OTP_REQUESTED]: z.object({ phone: z.string(), code: z.string().length(6), expires_at: isoDate }),
  [EVENTS.AUTH_MAGIC_LINK_ISSUED]: z.object({ user_id: uuid, phone: z.string(), url: z.string().url(), expires_at: isoDate }),
  [EVENTS.TENANT_CREATED]: z.object({ tenant_id: uuid, slug: z.string(), name: z.string(), owner_user_id: uuid.nullable(), owner_email: z.string().email(), owner_phone: z.string().nullable(), plan_code: z.string() }),
  [EVENTS.TENANT_STATUS_CHANGED]: z.object({ tenant_id: uuid, from: z.string(), to: z.string(), reason: z.string().nullable().optional() }),
  [EVENTS.BRANCH_UPDATED]: z.object({ branch_id: uuid, code: z.string(), latitude: z.number().nullable(), longitude: z.number().nullable() }),
  [EVENTS.SETTINGS_UPDATED]: z.object({ branch_id: uuid.nullable(), keys: z.array(z.string()) }),
  [EVENTS.TUTOR_STATUS_CHANGED]: z.object({ tutor_id: uuid, user_id: uuid.nullable(), from: z.string(), to: z.string() }),
  [EVENTS.STUDENT_CREATED]: z.object({ student_id: uuid, family_id: uuid }),
  [EVENTS.PACKAGE_UPDATED]: z.object({ package_id: uuid }),
  [EVENTS.LEAD_CONVERTED]: z.object({ lead_id: uuid, family_id: uuid, student_ids: z.array(uuid) }),
  [EVENTS.CONTRACT_CREATED]: z.object({
    contract_id: uuid, code: z.string(), branch_id: uuid, branch_code: z.string(), family_id: uuid, student_ids: z.array(uuid).min(1),
    subject_ids: z.array(uuid), package_id: uuid, tutor_id: uuid.nullable(), mode: MODE, is_trial: z.boolean(),
    family_address_id: uuid.nullable(), room_id: uuid.nullable(), meeting_url: z.string().nullable(),
    reference_point: z.object({ lat: z.number(), lng: z.number() }).nullable(),
    session_duration_min: z.number().int().positive(), quota_total: z.number().int().nonnegative(),
    price_per_session: money, tutor_fee_per_session: money, transport_fee: money,
    transport_billing: z.enum(['charge_parent', 'pay_tutor', 'both', 'none']), registration_fee: money,
    schedule_type: z.enum(['fixed', 'tentative']),
    schedule: z.array(z.object({ weekday: z.number().int().min(0).max(6), start_time: z.string(), end_time: z.string() })),
    schedule_preference: z.string().nullable(), start_date: z.string(), status: z.string(),
  }),
  [EVENTS.CONTRACT_UPDATED]: z.object({ contract_id: uuid, changes: z.record(z.any()), effective_from: z.string().nullable() }),
  [EVENTS.CONTRACT_CANCELLED]: z.object({ contract_id: uuid, reason: z.string() }),
  [EVENTS.CONTRACT_STATUS_CHANGED]: z.object({ contract_id: uuid, from: z.string(), to: z.string() }),
  [EVENTS.JOB_ORDER_OPENED]: z.object({ job_order_id: uuid, code: z.string(), contract_id: uuid, eligible_tutor_ids: z.array(uuid) }),
  [EVENTS.JOB_ORDER_FILLED]: z.object({ job_order_id: uuid, code: z.string(), contract_id: uuid, tutor_id: uuid, rejected_tutor_ids: z.array(uuid) }),
  [EVENTS.SCHEDULE_CONFIRMED]: z.object({ contract_id: uuid, tutor_id: uuid, first_session_at: isoDate, sessions_generated: z.number().int() }),
  [EVENTS.SESSION_GENERATED]: z.object({ contract_id: uuid, session_ids: z.array(uuid) }),
  [EVENTS.SESSION_RESCHEDULED]: z.object({ old_session_id: uuid, new_session_id: uuid, contract_id: uuid, new_starts_at: isoDate, new_tutor_id: uuid }),
  [EVENTS.SESSION_CANCELLED]: z.object({ session_id: uuid, contract_id: uuid, cancelled_by: z.enum(['admin', 'parent', 'tutor', 'system']), reason: z.string() }),
  [EVENTS.SESSION_CHECKED_IN]: z.object({ session_id: uuid, contract_id: uuid, tutor_id: uuid, mode: MODE, checked_in_at: isoDate, anomaly_flags: z.array(z.string()) }),
  [EVENTS.SESSION_CHECKED_OUT]: z.object({ session_id: uuid, checked_out_at: isoDate, actual_duration_min: z.number().int() }),
  [EVENTS.SESSION_REPORTED]: z.object({
    session_id: uuid, contract_id: uuid, tutor_id: uuid, branch_id: uuid, mode: MODE, is_substitution: z.boolean(),
    starts_at: isoDate, actual_duration_min: z.number().int(), reported_at: isoDate,
    students: z.array(z.object({ student_id: uuid, attendance: STUDENT_ATTENDANCE, understanding_score: z.number().int().min(1).max(5).nullable(), note_for_parent: z.string().nullable() })).min(1),
  }),
  [EVENTS.SESSION_NO_SHOW]: z.object({ session_id: uuid, contract_id: uuid, tutor_id: uuid }),
  [EVENTS.ATTENDANCE_DISPUTED]: z.object({ session_id: uuid, contract_id: uuid, tutor_id: uuid, student_ids: z.array(uuid), reason: z.string() }),
  [EVENTS.ATTENDANCE_RESOLVED]: z.object({ session_id: uuid, contract_id: uuid, tutor_id: uuid, decision: z.enum(['approved', 'cancelled']) }),
  [EVENTS.INVOICE_ISSUED]: z.object({ invoice_id: uuid, number: z.string(), family_id: uuid, contract_id: uuid.nullable(), total: money, due_date: z.string(), pay_url: z.string().nullable() }),
  [EVENTS.INVOICE_OVERDUE]: z.object({ invoice_id: uuid, number: z.string(), family_id: uuid, days_overdue: z.number().int() }),
  [EVENTS.INVOICE_PAID]: z.object({ invoice_id: uuid, number: z.string(), family_id: uuid, contract_id: uuid.nullable(), student_ids: z.array(uuid), quota_added: z.number().int(), receipt_id: uuid.nullable() }),
  [EVENTS.PAYMENT_RECEIVED]: z.object({ payment_id: uuid, invoice_id: uuid, amount: money, method: z.enum(['manual_transfer', 'midtrans']) }),
  [EVENTS.QUOTA_CRITICAL]: z.object({ contract_id: uuid, student_id: uuid, balance: z.number().int(), threshold: z.number().int() }),
  [EVENTS.QUOTA_EXHAUSTED]: z.object({ contract_id: uuid, student_id: uuid, balance: z.number().int(), unpaid_invoice_id: uuid.nullable() }),
  [EVENTS.PAYROLL_APPROVED]: z.object({ period_id: uuid, payroll_ids: z.array(uuid), tutor_ids: z.array(uuid) }),
  [EVENTS.PAYROLL_TRANSFERRED]: z.object({ period_id: uuid, payroll_ids: z.array(uuid) }),
  [EVENTS.MESSAGE_FAILED]: z.object({ message_id: uuid, notification_code: z.string(), channel: z.string(), error: z.string() }),
  [EVENTS.REPORT_GENERATED]: z.object({ report_id: uuid, report_type: z.string(), period: z.string() }),
};

const ENVELOPE = z.object({
  event_id: uuid,
  type: z.enum(Object.values(EVENTS)),
  version: z.number().int().positive(),
  occurred_at: isoDate,
  tenant_id: uuid.nullable(),
  request_id: z.string().nullable(),
  producer: z.string(),
  data: z.record(z.any()),
});

/**
 * PENERBIT setiap event. Sebuah service hanya boleh menerbitkan event miliknya.
 * Dicek oleh @arkela/common saat enqueueEvent().
 */
const PRODUCERS = Object.freeze({
  identity: [EVENTS.USER_ROLES_CHANGED, EVENTS.USER_DEACTIVATED, EVENTS.AUTH_OTP_REQUESTED, EVENTS.AUTH_MAGIC_LINK_ISSUED],
  tenant: [EVENTS.TENANT_CREATED, EVENTS.TENANT_STATUS_CHANGED, EVENTS.BRANCH_UPDATED, EVENTS.SETTINGS_UPDATED],
  masterdata: [EVENTS.TUTOR_STATUS_CHANGED, EVENTS.STUDENT_CREATED, EVENTS.PACKAGE_UPDATED],
  contract: [EVENTS.LEAD_CONVERTED, EVENTS.CONTRACT_CREATED, EVENTS.CONTRACT_UPDATED, EVENTS.CONTRACT_CANCELLED, EVENTS.CONTRACT_STATUS_CHANGED],
  scheduling: [EVENTS.JOB_ORDER_OPENED, EVENTS.JOB_ORDER_FILLED, EVENTS.SCHEDULE_CONFIRMED, EVENTS.SESSION_GENERATED, EVENTS.SESSION_RESCHEDULED, EVENTS.SESSION_CANCELLED],
  attendance: [EVENTS.SESSION_CHECKED_IN, EVENTS.SESSION_CHECKED_OUT, EVENTS.SESSION_REPORTED, EVENTS.SESSION_NO_SHOW, EVENTS.ATTENDANCE_DISPUTED, EVENTS.ATTENDANCE_RESOLVED],
  billing: [EVENTS.INVOICE_ISSUED, EVENTS.INVOICE_OVERDUE, EVENTS.INVOICE_PAID, EVENTS.PAYMENT_RECEIVED, EVENTS.QUOTA_CRITICAL, EVENTS.QUOTA_EXHAUSTED],
  payroll: [EVENTS.PAYROLL_APPROVED, EVENTS.PAYROLL_TRANSFERRED],
  notification: [EVENTS.MESSAGE_FAILED, EVENTS.REPORT_GENERATED],
});

/**
 * PELANGGAN setiap service. Menentukan binding queue "<serviceKey>.events".
 * Menambah langganan = ubah daftar ini + tambahkan handler di
 * services/<service>/src/events/handlers.js.
 */
const SUBSCRIPTIONS = Object.freeze({
  identity: [EVENTS.TENANT_STATUS_CHANGED, EVENTS.TUTOR_STATUS_CHANGED],
  tenant: [],
  masterdata: [EVENTS.TENANT_CREATED],
  contract: [EVENTS.JOB_ORDER_FILLED, EVENTS.SCHEDULE_CONFIRMED, EVENTS.INVOICE_PAID, EVENTS.QUOTA_EXHAUSTED],
  scheduling: [
    EVENTS.CONTRACT_CREATED, EVENTS.CONTRACT_UPDATED, EVENTS.CONTRACT_CANCELLED, EVENTS.TUTOR_STATUS_CHANGED,
    EVENTS.SESSION_CHECKED_IN, EVENTS.SESSION_REPORTED, EVENTS.SESSION_NO_SHOW, EVENTS.ATTENDANCE_DISPUTED, EVENTS.ATTENDANCE_RESOLVED,
    EVENTS.QUOTA_EXHAUSTED, EVENTS.INVOICE_PAID,
  ],
  attendance: [EVENTS.SESSION_RESCHEDULED, EVENTS.SESSION_CANCELLED],
  billing: [EVENTS.CONTRACT_CREATED, EVENTS.CONTRACT_UPDATED, EVENTS.CONTRACT_CANCELLED, EVENTS.SESSION_REPORTED, EVENTS.ATTENDANCE_DISPUTED, EVENTS.ATTENDANCE_RESOLVED],
  payroll: [EVENTS.CONTRACT_CREATED, EVENTS.CONTRACT_UPDATED, EVENTS.SESSION_REPORTED, EVENTS.ATTENDANCE_DISPUTED, EVENTS.ATTENDANCE_RESOLVED],
  notification: [
    EVENTS.AUTH_OTP_REQUESTED, EVENTS.AUTH_MAGIC_LINK_ISSUED, EVENTS.TENANT_CREATED, EVENTS.JOB_ORDER_OPENED, EVENTS.JOB_ORDER_FILLED,
    EVENTS.SCHEDULE_CONFIRMED, EVENTS.SESSION_RESCHEDULED, EVENTS.SESSION_CANCELLED, EVENTS.SESSION_CHECKED_IN, EVENTS.SESSION_REPORTED,
    EVENTS.INVOICE_ISSUED, EVENTS.INVOICE_OVERDUE, EVENTS.INVOICE_PAID, EVENTS.QUOTA_CRITICAL, EVENTS.PAYROLL_APPROVED,
  ],
});

function producerOf(type) {
  return Object.keys(PRODUCERS).find((k) => PRODUCERS[k].includes(type)) || null;
}

/** Validasi amplop + data. Melempar ZodError bila tidak sesuai. */
function validateEvent(envelope) {
  const env = ENVELOPE.parse(envelope);
  const schema = DATA_SCHEMAS[env.type];
  if (schema) env.data = schema.passthrough().parse(env.data);
  return env;
}

module.exports = { EXCHANGE, DEAD_LETTER_EXCHANGE, DEAD_LETTER_QUEUE, EVENTS, DATA_SCHEMAS, ENVELOPE, PRODUCERS, SUBSCRIPTIONS, producerOf, validateEvent };
