'use strict';

/**
 * Penjadwal job sederhana (interval). Job didefinisikan di services/<svc>/src/jobs.js:
 *   { name: 'close-payroll-period', everyMs: 60 * 60 * 1000, taskId: 'PAY-08', run: async (ctx) => {} }
 * Job yang run-nya notImplemented tidak dijalankan. Gunakan ctx.db.withSystem() bila lintas tenant.
 */
function startJobs(jobs, ctx) {
  const timers = [];
  for (const job of jobs || []) {
    if (!job.run || job.run.notImplemented) {
      ctx.logger.info({ job: job.name, task_id: job.taskId }, 'job belum diimplementasikan; dilewati');
      continue;
    }
    let busy = false;
    const tick = async () => {
      if (busy) return;
      busy = true;
      try {
        await job.run(ctx);
      } catch (err) {
        ctx.logger.error({ err, job: job.name }, 'job gagal');
      } finally {
        busy = false;
      }
    };
    const t = setInterval(tick, job.everyMs);
    t.unref();
    timers.push(t);
    ctx.logger.info({ job: job.name, everyMs: job.everyMs }, 'job terjadwal aktif');
  }
  return { stop: () => timers.forEach(clearInterval) };
}

module.exports = { startJobs };
