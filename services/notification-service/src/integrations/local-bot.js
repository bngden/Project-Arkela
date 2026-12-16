'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { telegram } = require('./telegram');
let cached;

async function getBot() {
  let token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token && process.platform === 'win32' && process.env.NODE_ENV !== 'production') {
    const file = path.join(process.env.LOCALAPPDATA, 'Arkela', 'telegram.dpapi');
    if (!fs.existsSync(file)) return null;
    const modified = fs.statSync(file).mtimeMs;
    if (cached?.modified === modified) return cached;
    const command =
      "$s=Get-Content -LiteralPath (Join-Path $env:LOCALAPPDATA 'Arkela/telegram.dpapi') | ConvertTo-SecureString; [System.Net.NetworkCredential]::new('', $s).Password";
    try {
      token = (
        await promisify(execFile)('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], { windowsHide: true })
      ).stdout.trim();
    } catch {
      throw new Error('Konfigurasi Telegram lokal tidak dapat dibuka.');
    }
    const api = telegram(token);
    cached = { api, id: String((await api.me()).id), modified };
    return cached;
  }
  if (!token) return null;
  if (!cached || cached.modified) {
    const api = telegram(token);
    cached = { api, id: String((await api.me()).id) };
  }
  return cached;
}
module.exports = { getBot };
