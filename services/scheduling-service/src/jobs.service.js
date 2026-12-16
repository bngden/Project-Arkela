'use strict';

const { enqueueEvent, uuidv7 } = require('@arkela/common');
const { assertTransition } = require('@arkela/contracts');
const { EVENTS } = require('@arkela/contracts');
const repo = require('./jobs.repository');
const schedulesRepo = require('./modules/schedules/schedules.repository');
const conflictsRepo = require('./modules/internal/internal.repository');
const { collectConflicts } = require('./modules/internal/internal.service');
const { generateSessions } = require('./modules/schedules/generate-sessions');

const DEFAULT_TIMEZONE = 'Asia/Jakarta';
const ROLLING_DAYS = 28;

async function expireJobOrders({ db, logger }) {
  const tenantIds = await db.withSystem((client) => repo.listTenantsWithExpiredOrders(client));
  let expiredCount = 0;
  for (const tenantId of tenantIds) {
    try {
      const count = await db.withTenant(tenantId, async (client) => {
        const candidates = await repo.listExpiredOpenOrders(client);
        let tenantCount = 0;
        for (const order of candidates) {
          assertTransition('job_order', order.status, 'expired');
          if (await repo.expireJobOrder(client, order.id)) tenantCount += 1;
        }
        return tenantCount;
      });
      expiredCount += count;
      if (count && logger) logger.info({ tenant_id: tenantId, expired_count: count }, 'job order kedaluwarsa diproses');
    } catch (err) {
      if (logger) logger.error({ err, tenant_id: tenantId, job: 'expire-job-orders' }, 'tenant gagal diproses; tenant lain tetap dilanjutkan');
    }
  }
  return { tenants_scanned: tenantIds.length, expired_count: expiredCount };
}

/**
 * Fail-closed unless Master Data confirms that the referenced package is monthly.
 * schedule_type is fixed/tentative and does not distinguish monthly from prepaid.
 */
async function rollMonthlySessions({ db, logger, internal, enqueueEvent: enqueue = enqueueEvent }) {
  const tenantIds = await db.withSystem((client) => repo.listTenantsWithMonthlyCandidates(client));
  let contractsScanned = 0;
  let sessionsGenerated = 0;
  let skippedUnverified = 0;
  for (const tenantId of tenantIds) {
    let candidates;
    try {
      candidates = await db.withTenant(tenantId, (client) => repo.listMonthlyCandidates(client));
    } catch (err) {
      if (logger) logger.error({ err, tenant_id: tenantId, job: 'roll-monthly-sessions' }, 'tenant gagal diperiksa; tenant lain tetap dilanjutkan');
      continue;
    }
    for (const candidate of candidates) {
      contractsScanned += 1;
      let packageInfo;
      let packageId = candidate.package_id;
      try {
        if (!internal) throw new Error('Internal Master Data client tidak tersedia.');
        if (!packageId) {
          const contractResponse = await internal.get('contract', `/internal/contracts/${candidate.contract_id}`, {
            tenantId, requestId: 'job:roll-monthly-sessions',
          });
          const contract = contractResponse && (contractResponse.contract || contractResponse);
          packageId = contract && contract.package_id;
          if (!packageId) throw new Error('Contract Service tidak mengembalikan package_id.');
        }
        const response = await internal.get('masterdata', `/internal/packages/${packageId}`, {
          tenantId, requestId: 'job:roll-monthly-sessions',
        });
        packageInfo = response && (response.package || response);
      } catch (err) {
        skippedUnverified += 1;
        if (logger) logger.warn({ err, tenant_id: tenantId, contract_id: candidate.contract_id, package_id: packageId },
          'kontrak tidak di-roll karena billing_scheme paket tidak dapat diverifikasi');
        continue;
      }
      if (!packageInfo || packageInfo.billing_scheme !== 'monthly') continue;
      try {
        const created = await db.withTenant(tenantId, async (client) => {
          const snapshot = await repo.lockMonthlyContract(client, candidate.contract_id);
          if (!snapshot || snapshot.status !== 'active' || !snapshot.tutor_id) return [];
          if (snapshot.package_id && snapshot.package_id !== packageId) return [];
          if (!snapshot.package_id) await repo.cacheContractPackage(client, snapshot.contract_id, packageId);
          const patterns = await schedulesRepo.listActivePatterns(client, snapshot.contract_id);
          if (!patterns.length) return [];
          const today = localDate(DEFAULT_TIMEZONE);
          const horizonEnd = addLocalDays(today, ROLLING_DAYS);
          const generationLimit = patterns.length * (Math.floor(ROLLING_DAYS / 7) + 1);
          if (generationLimit > 10000) throw new Error('Jumlah pola terlalu besar untuk rolling 4 minggu.');
          const plan = generateSessions(patterns, today, generationLimit, DEFAULT_TIMEZONE, [])
            .filter((session) => session.local_date < horizonEnd
              && Date.parse(session.starts_at) > Date.now()
              && session.local_date >= dateOnly(patterns[session.pattern_index].valid_from));
          if (!plan.length) return [];
          const existing = await repo.listSessionsInWindow(client, snapshot.contract_id,
            localMidnightUtc(today), localMidnightUtc(horizonEnd));
          const existingStarts = new Set(existing.map((session) => new Date(session.starts_at).toISOString()));
          const missing = plan.filter((session) => !existingStarts.has(session.starts_at));
          if (!missing.length) return [];

          const conflictStart = new Date(Math.min(...missing.map((session) => Date.parse(session.starts_at))) - 30 * 60000);
          const conflictEnd = new Date(Math.max(...missing.map((session) => Date.parse(session.ends_at))) + 30 * 60000);
          const possibleConflicts = await conflictsRepo.listPotentialConflicts(client, {
            start: conflictStart, end: conflictEnd, tutorId: snapshot.tutor_id,
            roomId: snapshot.room_id, studentIds: snapshot.student_ids || [],
          });
          const conflicts = collectConflicts(missing, possibleConflicts, {
            branch_id: snapshot.branch_id, room_id: snapshot.room_id, tutor_id: snapshot.tutor_id,
            student_ids: snapshot.student_ids || [], reference_point: snapshot.reference_point || null,
          });
          const blockedStarts = new Set(conflicts.map((conflict) => conflict.starts_at));
          const toCreate = missing.filter((session) => !blockedStarts.has(session.starts_at));
          if (conflicts.length && logger) logger.warn({ tenant_id: tenantId, contract_id: snapshot.contract_id, conflicts },
            'sebagian sesi rolling dilewati karena bentrok jadwal');
          const inserted = [];
          for (const session of toCreate) {
            const pattern = patterns[session.pattern_index];
            const createdSession = await schedulesRepo.insertSession(client, {
              id: uuidv7(), tenant_id: tenantId, branch_id: snapshot.branch_id,
              contract_id: snapshot.contract_id, schedule_pattern_id: pattern.id,
              tutor_id: snapshot.tutor_id, room_id: snapshot.room_id, mode: snapshot.mode,
              starts_at: session.starts_at, ends_at: session.ends_at,
              reference_point: snapshot.reference_point, meeting_url: snapshot.meeting_url,
            });
            await schedulesRepo.insertSessionStudents(client, tenantId, createdSession.id, snapshot.student_ids || []);
            inserted.push(createdSession);
          }
          if (inserted.length) await enqueue(client, {
            producer: 'scheduling', type: EVENTS.SESSION_GENERATED,
            tenantId, requestId: 'job:roll-monthly-sessions',
            data: { contract_id: snapshot.contract_id, session_ids: inserted.map((session) => session.id) },
          });
          return inserted;
        });
        sessionsGenerated += created.length;
      } catch (err) {
        if (logger) logger.error({ err, tenant_id: tenantId, contract_id: candidate.contract_id }, 'kontrak gagal di-roll; kontrak lain tetap dilanjutkan');
      }
    }
  }
  return { tenants_scanned: tenantIds.length, monthly_contracts_scanned: contractsScanned, sessions_generated: sessionsGenerated, skipped_unverified: skippedUnverified };
}

function localDate(timezone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date()).filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function addLocalDays(dateText, days) {
  const date = new Date(`${dateText}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function localMidnightUtc(dateText) {
  // Asia/Jakarta is the current documented fallback; Tenant timezone integration is still pending.
  return new Date(`${dateText}T00:00:00+07:00`);
}

function dateOnly(value) {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

module.exports = { expireJobOrders, rollMonthlySessions };
