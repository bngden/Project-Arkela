'use strict';

const { randomUUID, randomBytes } = require('node:crypto');
const { createInterface } = require('node:readline/promises');
const { setTimeout: wait } = require('node:timers/promises');
const { loadConfig, createDb } = require('@arkela/common');
const { SERVICES } = require('@arkela/contracts');
const { telegram } = require('../src/integrations/telegram');

async function demo() {
  const config = loadConfig('notification');
  if (config.isProduction || !['127.0.0.1', 'localhost'].includes(new URL(config.databaseUrl).hostname))
    throw new Error('Gunakan database lokal.');
  const action = process.argv[2];
  const db = createDb(config.databaseUrl);
  try {
    if (action === 'pair' || action === 'offline') {
      for (const name of ['billing', 'notification']) {
        const res = await fetch('http://127.0.0.1:' + SERVICES[name].port + '/ready');
        if (!res.ok) throw new Error(name + ' belum siap');
      }
      let chat = 1,
        botId = 0;
      if (action === 'pair') {
        const api = telegram(process.env.TELEGRAM_BOT_TOKEN || '');
        const me = await api.me();
        botId = me.id;
        const code = '/hubungkan_' + randomBytes(12).toString('hex');
        const input = createInterface({ input: process.stdin, output: process.stderr });
        try {
          await input.question(
            'Kirim kode ini di chat pribadi https://t.me/' +
              me.username +
              '\n' +
              code +
              '\nTekan Enter untuk menguji tagihan dan pelunasan Rp50.000. ',
          );
          chat = await api.privateChat(code);
        } finally {
          input.close();
        }
      }
      const tenant = randomUUID(),
        family = randomUUID();
      await db.withTenant(tenant, (c) =>
        c.query('INSERT INTO telegram_links(tenant_id,family_id,parent_user_id,chat_id,bot_id,demo) VALUES($1,$2,$3,$4,$5,true)', [
          tenant,
          family,
          randomUUID(),
          chat,
          botId,
        ]),
      );
      process.stdout.write(tenant + ' ' + family + '\n');
    } else if (action === 'check') {
      const tenant = process.argv[3];
      for (let n = 0; n < 45; n++) {
        const { rows } = await db.withTenant(tenant, (c) =>
          c.query(
            `SELECT notification_code,status,variables->>'text' AS body,variables->>'bot_id' AS bot FROM outbound_messages WHERE tenant_id=$1 AND channel='telegram'`,
            [tenant],
          ),
        );
        const issued = rows.find((r) => r.notification_code === 'N-06');
        const paid = rows.find((r) => r.notification_code === 'N-08');
        if (issued && paid && issued.body.includes('50.000') && paid.body.includes('LUNAS')) {
          if (issued.bot === '0') {
            await db.withTenant(tenant, (c) =>
              c.query("UPDATE outbound_messages SET status='held' WHERE tenant_id=$1 AND channel='telegram' AND variables->>'bot_id'='0'", [
                tenant,
              ]),
            );
            process.stdout.write('Uji offline berhasil. Kedua pesan masuk antrean Telegram tanpa dikirim.\n');
            return;
          }
          if (rows.every((r) => r.status === 'sent')) {
            process.stdout.write('Telegram menerima tagihan dan konfirmasi lunas.\n');
            return;
          }
        }
        await wait(1000);
      }
      throw new Error('Pengiriman belum terkonfirmasi. Periksa log notification-service dan koneksi Telegram.');
    }
  } finally {
    await db.close();
  }
}
demo().catch((err) => {
  process.stderr.write(err.message + '\n');
  process.exitCode = 1;
});
