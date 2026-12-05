'use strict';

const path = require('node:path');
const { bootstrapService } = require('@arkela/common');
const { buildRouter } = require('./routes');
const { buildHandlers } = require('./events/handlers');
const { buildJobs } = require('./jobs');
const { loadKeys } = require('./keys');

/**
 * Titik masuk Identity & Access Service.
 * Berbeda dari service lain: memuat kunci privat JWT dan memakai getKey lokal
 * (tidak memanggil JWKS miliknya sendiri lewat HTTP).
 */
const keys = loadKeys();

bootstrapService({
  key: 'identity',
  serviceDir: path.join(__dirname, '..'),
  getKey: keys.getKey,
  buildRouter: (deps) => buildRouter({ ...deps, keys }),
  handlers: buildHandlers,
  jobs: buildJobs,
}).catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Gagal menyalakan identity-service:', err);
  process.exit(1);
});
