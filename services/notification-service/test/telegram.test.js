'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { telegram } = require('../src/integrations/telegram');

test('Token lokal Windows tetap terbaca tanpa PSModulePath bawaan', { skip: process.platform !== 'win32' }, async (t) => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { execFileSync } = require('node:child_process');
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'arkela-dpapi-'));
  const dir = path.join(root, 'Arkela');
  const file = path.join(dir, 'telegram.dpapi');
  fs.mkdirSync(dir);
  t.after(() => {
    if (fs.existsSync(file)) fs.unlinkSync(file);
    fs.rmdirSync(dir);
    fs.rmdirSync(root);
  });
  const env = { ...process.env, LOCALAPPDATA: root, TELEGRAM_BOT_TOKEN: '', NODE_ENV: 'test', PSModulePath: dir };
  const script = [
    "$ErrorActionPreference='Stop'",
    "Import-Module (Join-Path $PSHOME 'Modules/Microsoft.PowerShell.Security/Microsoft.PowerShell.Security.psd1')",
    "ConvertTo-SecureString '123:dummy' -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -Encoding ascii -LiteralPath (Join-Path $env:LOCALAPPDATA 'Arkela/telegram.dpapi')",
  ].join('; ');
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { env, windowsHide: true });
  const check = `global.fetch=async url=>({json:async()=>({ok:url.includes('123:dummy'),result:{id:123}})});
    require('./src/integrations/local-bot').getBot().then(bot=>require('node:assert/strict').equal(bot.id,'123'));`;
  execFileSync(process.execPath, ['-e', check], { env, cwd: path.join(__dirname, '..'), windowsHide: true });
});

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
