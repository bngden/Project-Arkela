'use strict';

const { randomUUID, randomBytes } = require('node:crypto');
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
      for (const name of ['billing', 'notification', ...(process.argv[3] === 'all' ? ['payroll'] : [])]) {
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
        process.stderr.write(
          'Kirim kode ini di chat pribadi https://t.me/' +
            me.username +
            '\n' +
            code +
            '\nDemo menunggu pesan selama 120 detik.\n',
        );
        for (let n = 0; n < 60; n++) {
          try {
            chat = await api.privateChat(code);
            break;
          } catch {
            await wait(2000);
          }
        }
        if (!chat) throw new Error('Kode tidak diterima dalam 120 detik.');
      }
      const tenant = randomUUID(),
        family = randomUUID();
      await db.withTenant(tenant, (c) =>
        c.query('INSERT INTO telegram_links(tenant_id,subject_id,user_id,chat_id,bot_id,demo) VALUES($1,$2,$3,$4,$5,true)', [
          tenant,
          family,
          randomUUID(),
          chat,
          botId,
        ]),
      );
      if (process.argv[3] === 'all') {
        const tutor = randomUUID();
        await db.withTenant(tenant, (c) =>
          c.query(
            "INSERT INTO telegram_links(tenant_id,subject_type,subject_id,user_id,chat_id,bot_id,demo) VALUES($1,'tutor',$2,$3,$4,$5,true)",
            [tenant, tutor, randomUUID(), chat, botId],
          ),
        );
        process.stdout.write([tenant, family, tutor].join(' ') + '\n');
      } else process.stdout.write(tenant + ' ' + family + '\n');
    } else if (action === 'check') {
      const tenant = process.argv[3];
      for (let n = 0; n < 90; n++) {
        const { rows } = await db.withTenant(tenant, (c) =>
          c.query(
            `SELECT *,variables->>'text' AS body,variables->>'bot_id' AS bot FROM outbound_messages WHERE tenant_id=$1 AND channel='telegram'`,
            [tenant],
          ),
        );
        const issued = rows.find((r) => r.notification_code === 'N-06');
        const paid = rows.find((r) => r.notification_code === 'N-08');
        const slip = rows.find((r) => r.notification_code === 'N-13');
        if (issued && paid && (process.argv[4] !== 'all' || slip) && issued.body.includes('50.000') && paid.body.includes('LUNAS')) {
          if (issued.bot === '0') {
            const files = await Promise.all(rows.map((r) => require('../src/documents/attachment').download(config.storage, r)));
            if (files.some((f) => f.waiting)) {
              await wait(1000);
              continue;
            }
            const fs = require('node:fs');
            const path = require('node:path');
            const dir = path.join(require('node:os').tmpdir(), 'arkela-pdf-' + tenant);
            fs.mkdirSync(dir, { recursive: true });
            for (const f of files) fs.writeFileSync(path.join(dir, f.name), f.bytes);
            process.stdout.write('Dokumen contoh tersimpan di ' + dir + '\n');
            await db.withTenant(tenant, (c) =>
              c.query("UPDATE outbound_messages SET status='held' WHERE tenant_id=$1 AND channel='telegram' AND variables->>'bot_id'='0'", [
                tenant,
              ]),
            );
            process.stdout.write('Uji offline berhasil. PDF diunduh tanpa mengirim ke Telegram.\n');
            return;
          }
          if (rows.every((r) => r.status === 'sent')) {
            process.stdout.write('Telegram menerima ' + rows.length + ' dokumen.\n');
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
