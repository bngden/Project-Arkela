'use strict';

const pino = require('pino');

/**
 * Logger JSON terstruktur (NFR-27). Field sensitif disamarkan otomatis.
 * Pakai logger ini, jangan console.log di kode service.
 */
function createLogger({ service, level = 'info' }) {
  return pino({
    level,
    base: { service },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        '*.password',
        '*.password_hash',
        '*.otp',
        '*.code',
        '*.nik',
        '*.bank_account',
        '*.client_secret',
        '*.refresh_token',
        '*.access_token',
      ],
      censor: '[DISAMARKAN]',
    },
  });
}

module.exports = { createLogger };
