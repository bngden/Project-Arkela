'use strict';

const amqp = require('amqplib');
const { EXCHANGE, DEAD_LETTER_EXCHANGE, DEAD_LETTER_QUEUE, SUBSCRIPTIONS, validateEvent } = require('@arkela/contracts');

const MAX_RETRY = 5;

/**
 * Koneksi RabbitMQ standar.
 * - publish(envelope)        : dipakai outbox relay (JANGAN dipanggil langsung dari kode bisnis).
 * - consume({ db, handlers }): mengikat queue "<serviceKey>.events" ke SUBSCRIPTIONS service.
 */
async function createBroker({ url, serviceKey, logger }) {
  const connection = await amqp.connect(url);
  connection.on('error', (err) => logger.error({ err }, 'rabbitmq connection error'));
  connection.on('close', () => logger.warn('koneksi rabbitmq tertutup'));

  const pub = await connection.createConfirmChannel();
  await pub.assertExchange(EXCHANGE, 'topic', { durable: true });
  await pub.assertExchange(DEAD_LETTER_EXCHANGE, 'fanout', { durable: true });
  await pub.assertQueue(DEAD_LETTER_QUEUE, { durable: true });
  await pub.bindQueue(DEAD_LETTER_QUEUE, DEAD_LETTER_EXCHANGE, '');

  function publish(envelope) {
    return new Promise((resolve, reject) => {
      pub.publish(
        EXCHANGE,
        envelope.type,
        Buffer.from(JSON.stringify(envelope)),
        { persistent: true, contentType: 'application/json', messageId: envelope.event_id, type: envelope.type },
        (err) => (err ? reject(err) : resolve()),
      );
    });
  }

  /**
   * handlers: { [eventType]: async (event, { client, logger }) => {} }
   * Handler dijalankan di dalam transaksi DB yang sama dengan pencatatan processed_events,
   * sehingga event yang terkirim dua kali hanya diproses sekali (konsumen idempoten).
   */
  async function consume({ db, handlers }) {
    const queue = `${serviceKey}.events`;
    const ch = await connection.createChannel();
    await ch.prefetch(10);
    await ch.assertQueue(queue, { durable: true, arguments: { 'x-dead-letter-exchange': DEAD_LETTER_EXCHANGE } });
    for (const type of SUBSCRIPTIONS[serviceKey] || []) await ch.bindQueue(queue, EXCHANGE, type);

    await ch.consume(queue, async (msg) => {
      if (!msg) return;
      let event;
      try {
        event = validateEvent(JSON.parse(msg.content.toString('utf8')));
      } catch (err) {
        logger.error({ err }, 'event tidak valid, dipindah ke DLQ');
        ch.nack(msg, false, false);
        return;
      }
      const log = logger.child({ event_id: event.event_id, event_type: event.type, tenant_id: event.tenant_id, request_id: event.request_id });
      const handler = handlers[event.type];
      if (!handler || handler.notImplemented) {
        log.warn({ task_id: handler && handler.taskId }, 'handler event belum diimplementasikan; event dilewati');
        ch.ack(msg);
        return;
      }
      try {
        const run = async (client) => {
          const { rowCount } = await client.query(
            'INSERT INTO processed_events (event_id, type) VALUES ($1, $2) ON CONFLICT DO NOTHING',
            [event.event_id, event.type],
          );
          if (rowCount === 0) {
            log.info('event sudah pernah diproses; dilewati');
            return;
          }
          await handler(event, { client, logger: log });
        };
        if (event.tenant_id) await db.withTenant(event.tenant_id, run);
        else await db.withSystem(run);
        ch.ack(msg);
      } catch (err) {
        const retry = Number((msg.properties.headers || {})['x-retry'] || 0);
        if (retry < MAX_RETRY) {
          const delay = 1000 * 2 ** retry;
          log.warn({ err, retry: retry + 1, delay }, 'handler gagal; dijadwalkan ulang');
          ch.ack(msg);
          setTimeout(() => {
            ch.sendToQueue(queue, msg.content, { ...msg.properties, headers: { ...(msg.properties.headers || {}), 'x-retry': retry + 1 } });
          }, delay).unref();
        } else {
          log.error({ err }, 'handler gagal setelah batas retry; dipindah ke DLQ');
          ch.nack(msg, false, false);
        }
      }
    });
    logger.info({ queue, bindings: SUBSCRIPTIONS[serviceKey] }, 'consumer event aktif');
  }

  return {
    publish,
    consume,
    isConnected: () => Boolean(connection.connection && connection.connection.stream && !connection.connection.stream.destroyed),
    close: async () => {
      await connection.close().catch(() => {});
    },
  };
}

module.exports = { createBroker, MAX_RETRY };
