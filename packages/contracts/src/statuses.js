'use strict';

/**
 * MESIN STATUS (state machine) entitas utama sesuai SRS Arkela Bab 7.2.
 * Transisi di luar daftar ini WAJIB ditolak backend dengan
 * kode galat INVALID_STATE_TRANSITION. Gunakan assertTransition().
 */
const MACHINES = Object.freeze({
  tenant: {
    trial: ['active', 'terminated'],
    active: ['past_due'],
    past_due: ['active', 'suspended'],
    suspended: ['active', 'terminated'],
    terminated: [],
  },
  contract: {
    draft: ['open', 'tentative', 'active', 'cancelled'],
    open: ['tentative', 'active', 'cancelled'],
    tentative: ['active', 'cancelled'],
    active: ['paused', 'completed', 'cancelled'],
    paused: ['active', 'cancelled'],
    completed: [],
    cancelled: [],
  },
  session: {
    scheduled: ['ongoing', 'cancelled', 'rescheduled', 'on_hold', 'no_show'],
    on_hold: ['scheduled', 'cancelled'],
    ongoing: ['done'],
    done: ['reported'],
    reported: ['disputed'],
    disputed: ['reported', 'cancelled'],
    no_show: ['reported', 'cancelled'],
    rescheduled: [],
    cancelled: [],
  },
  invoice: {
    draft: ['issued', 'void'],
    issued: ['partially_paid', 'paid', 'overdue', 'void'],
    partially_paid: ['paid', 'overdue'],
    overdue: ['partially_paid', 'paid', 'void'],
    paid: [],
    void: [],
  },
  payroll: { draft: ['approved'], approved: ['transferred'], transferred: [] },
  job_order: { open: ['filled', 'expired', 'cancelled'], filled: [], expired: [], cancelled: [] },
  job_application: { submitted: ['accepted', 'rejected', 'withdrawn'], accepted: [], rejected: [], withdrawn: [] },
  lead: {
    new: ['contacted', 'lost'],
    contacted: ['trial', 'negotiation', 'converted', 'lost'],
    trial: ['negotiation', 'converted', 'lost'],
    negotiation: ['converted', 'lost'],
    converted: [],
    lost: [],
  },
  tutor: {
    pending: ['approved', 'blocked'],
    approved: ['suspended', 'blocked', 'archived'],
    suspended: ['approved', 'blocked'],
    blocked: [],
    archived: [],
  },
  ticket: {
    open: ['in_progress', 'resolved'],
    in_progress: ['waiting', 'resolved'],
    waiting: ['in_progress', 'resolved'],
    resolved: ['closed', 'in_progress'],
    closed: [],
  },
});

function canTransition(machine, from, to) {
  const m = MACHINES[machine];
  if (!m) throw new Error(`Mesin status tidak dikenal: ${machine}`);
  return Array.isArray(m[from]) && m[from].includes(to);
}

/** Lempar error berkode INVALID_STATE_TRANSITION bila transisi tidak sah. */
function assertTransition(machine, from, to) {
  if (!canTransition(machine, from, to)) {
    const err = new Error(`Transisi ${machine} dari "${from}" ke "${to}" tidak diizinkan.`);
    err.code = 'INVALID_STATE_TRANSITION';
    err.details = { machine, from, to, allowed: (MACHINES[machine] || {})[from] || [] };
    throw err;
  }
}

function statusesOf(machine) {
  return Object.keys(MACHINES[machine] || {});
}

module.exports = { MACHINES, canTransition, assertTransition, statusesOf };
