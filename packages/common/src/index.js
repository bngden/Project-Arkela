'use strict';

/**
 * @arkela/common — fondasi bersama SEMUA service. Sebelum membuat helper baru,
 * periksa daftar ekspor di bawah. Jika fungsi yang dibutuhkan sudah ada, PAKAI;
 * jika belum ada dan berguna lintas service, tambahkan DI SINI (bukan di service).
 */
module.exports = {
  // konfigurasi & log
  ...require('./config'),
  ...require('./logger'),
  // galat & id
  ...require('./errors'),
  ...require('./ids'),
  // auth
  ...require('./auth/jwt'),
  ...require('./http/middleware/auth'),
  // http
  ...require('./http/createApp'),
  ...require('./http/middleware/asyncHandler'),
  ...require('./http/middleware/validate'),
  ...require('./http/middleware/idempotency'),
  ...require('./http/middleware/notImplemented'),
  ...require('./http/middleware/errorHandler'),
  ...require('./http/middleware/requestId'),
  // database
  ...require('./db'),
  ...require('./db/migrate'),
  // event
  ...require('./events/outbox'),
  ...require('./events/broker'),
  ...require('./events/relay'),
  // klien internal, job, redis, bootstrap
  ...require('./clients/internal'),
  ...require('./jobs'),
  ...require('./redis'),
  ...require('./bootstrap'),
};
