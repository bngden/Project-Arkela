'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { telegram } = require('../src/integrations/telegram');

test('NTF-32 hanya mengirim contoh ke chat pribadi dengan kode yang cocok', async () => {
  const sent = [];
  const bot = telegram('123:dummy', async (url, options) => {
    const message = { chat: { type: 'private', id: 8 }, from: { id: 8 }, text: '/tes_abc' };
    const updates = [{ message: { ...message, chat: { type: 'group', id: 8 } } }, { message }];
    if (url.endsWith('/sendMessage')) sent.push(JSON.parse(options.body));
    return { json: async () => ({ ok: true, result: url.endsWith('/getUpdates') ? updates : { message_id: 9 } }) };
  });
  await assert.rejects(bot.testInvoice('/tes_salah'), /belum ditemukan/);
  assert.equal(await bot.testInvoice('/tes_abc'), 9);
  assert.deepEqual(
    sent.map((s) => s.chat_id),
    [8],
  );
  assert.match(sent[0].text, /Tidak ada tagihan/);
});

test('NTF-32 galat jaringan tidak menampilkan token', async () => {
  const bot = telegram('123:dummy', async (url) => {
    throw new Error(url);
  });
  await assert.rejects(bot.me(), (err) => !err.message.includes('dummy') && /koneksi/.test(err.message));
});
