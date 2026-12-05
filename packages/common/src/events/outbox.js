'use strict';

const { validateEvent, PRODUCERS } = require('@arkela/contracts');
const { uuidv7 } = require('../ids');

/**
 * TRANSACTIONAL OUTBOX — satu-satunya cara menerbitkan event.
 * Panggil di dalam transaksi yang sama dengan perubahan data:
 *
 *   await db.withTenant(tenantId, async (client) => {
 *     await repo.insertSession(client, ...);
 *     await enqueueEvent(client, { producer: 'scheduling', type: EVENTS.SESSION_RESCHEDULED, tenantId, requestId, data });
 *   });
 *
 * Outbox relay (startOutboxRelay) yang akan mengirimnya ke RabbitMQ.
 */
async function enqueueEvent(client, { producer, type, tenantId = null, requestId = null, data, version = 1 }) {
  if (!PRODUCERS[producer] || !PRODUCERS[producer].includes(type)) {
    throw new Error(`Service "${producer}" tidak berhak menerbitkan event "${type}". Cek PRODUCERS di @arkela/contracts.`);
  }
  const envelope = validateEvent({
    event_id: uuidv7(),
    type,
    version,
    occurred_at: new Date().toISOString(),
    tenant_id: tenantId,
    request_id: requestId,
    producer,
    data,
  });
  await client.query(
    'INSERT INTO outbox_events (id, tenant_id, type, payload) VALUES ($1, $2, $3, $4)',
    [envelope.event_id, tenantId, type, JSON.stringify(envelope)],
  );
  return envelope;
}

module.exports = { enqueueEvent };
