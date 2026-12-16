'use strict';

// Alat operator. Sampaikan kode hanya melalui kanal orang tua yang telah diverifikasi.
const { randomBytes } = require('node:crypto');
const { createInterface } = require('node:readline/promises');
const { z } = require('zod');
const { createDb, createInternalClient, createLogger, loadConfig } = require('@arkela/common');
const { getBot } = require('../src/integrations/local-bot');

async function link() {
  const [tenantId, subject, user] = z.array(z.string().uuid()).length(3).parse(process.argv.slice(2, 5));
  const kind = z.enum(['family', 'tutor']).parse(process.argv[5] || 'family');
  const config = loadConfig('notification');
  const internal = createInternalClient({ config, logger: createLogger({ service: 'notification' }) });
  const verify = async () => {
    const contact = await internal.get(
      'masterdata',
      kind === 'family' ? '/internal/families/' + subject + '/contacts' : '/internal/tutors/' + subject,
      { tenantId },
    );
    if ((kind === 'family' ? contact?.parent_user_id : contact?.user_id) !== user) throw new Error('Identitas penerima tidak cocok.');
  };
  await verify();
  const bot = await getBot();
  if (!bot) throw new Error('Konfigurasikan bot terlebih dahulu.');
  const me = await bot.api.me();
  const code = '/hubungkan_' + randomBytes(16).toString('hex');
  const input = createInterface({ input: process.stdin, output: process.stdout });
  const expiry = Date.now() + 300000;
  try {
    await input.question(
      'Minta penerima terverifikasi mengirim ' + code + ' ke https://t.me/' + me.username + ' dalam 5 menit. Tekan Enter setelah dikirim. ',
    );
  } finally {
    input.close();
  }
  if (Date.now() > expiry) throw new Error('Kode kedaluwarsa.');
  const chat = await bot.api.privateChat(code);
  await verify();
  const db = createDb(config.databaseUrl);
  try {
    await db.withTenant(tenantId, (c) =>
      c.query(
        `INSERT INTO telegram_links(tenant_id,subject_id,user_id,chat_id,bot_id,subject_type)
 VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(tenant_id,subject_type,subject_id) DO UPDATE SET user_id=excluded.user_id,
 chat_id=excluded.chat_id,bot_id=excluded.bot_id,demo=false`,
        [tenantId, subject, user, chat, bot.id, kind],
      ),
    );
    process.stdout.write('Telegram penerima terhubung.\n');
  } finally {
    await db.close();
  }
}
link().catch((err) => {
  process.stderr.write(err.message + '\n');
  process.exitCode = 1;
});
