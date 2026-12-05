'use strict';

/**
 * OUTBOX RELAY — membaca outbox_events yang belum terkirim lalu menerbitkannya.
 * Dijalankan otomatis oleh bootstrapService(); service tidak perlu memanggilnya sendiri.
 */
function startOutboxRelay({ db, broker, logger, intervalMs = 1000, batchSize = 50 }) {
  let running = false;
  let stopped = false;

  async function tick() {
    if (running || stopped) return;
    running = true;
    try {
      await db.withTransaction(async (client) => {
        const { rows } = await client.query(
          `SELECT id, payload FROM outbox_events
           WHERE published_at IS NULL
           ORDER BY created_at
           LIMIT $1
           FOR UPDATE SKIP LOCKED`,
          [batchSize],
        );
        for (const row of rows) {
          try {
            await broker.publish(row.payload);
            await client.query('UPDATE outbox_events SET published_at = now() WHERE id = $1', [row.id]);
          } catch (err) {
            await client.query('UPDATE outbox_events SET attempts = attempts + 1, last_error = $2 WHERE id = $1', [row.id, String(err.message).slice(0, 500)]);
            logger.error({ err, event_id: row.id }, 'gagal menerbitkan event; dicoba lagi pada siklus berikutnya');
            break;
          }
        }
      });
    } catch (err) {
      logger.error({ err }, 'outbox relay error');
    } finally {
      running = false;
    }
  }

  const timer = setInterval(tick, intervalMs);
  timer.unref();
  return {
    stop() {
      stopped = true;
      clearInterval(timer);
    },
    tick,
  };
}

module.exports = { startOutboxRelay };
