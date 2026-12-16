'use strict';

const { randomBytes } = require('node:crypto');
const { createInterface } = require('node:readline/promises');
const { telegram } = require('../src/integrations/telegram');

async function main() {
  const input = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const bot = telegram(process.env.TELEGRAM_BOT_TOKEN || '');
    const me = await bot.me();
    const code = '/tes_' + randomBytes(8).toString('hex');
    process.stdout.write(
      'Buka https://t.me/' + me.username + ' dan tekan Start.\nKirim pesan berikut ke bot secara pribadi:\n' + code + '\n',
    );
    await input.question('Setelah dikirim, tekan Enter di sini untuk menerima invoice contoh. ');
    const id = await bot.testInvoice(code);
    process.stdout.write('Telegram menerima pesan uji ID ' + id + '. Cek chat bot.\n');
  } finally {
    input.close();
  }
}

main().catch((err) => {
  process.stderr.write(err.message + '\n');
  process.exitCode = 1;
});
