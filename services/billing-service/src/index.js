'use strict';

const path = require('node:path');
const { bootstrapService } = require('@arkela/common');
const { buildRouter } = require('./routes');
const { buildHandlers } = require('./events/handlers');
const { buildJobs } = require('./jobs');

/**
 * Titik masuk Billing & Payment Service. JANGAN menambah setup Express/DB/broker di sini;
 * semuanya sudah ditangani bootstrapService() dari @arkela/common.
 */
bootstrapService({
  key: 'billing',
  serviceDir: path.join(__dirname, '..'),
  buildRouter,
  handlers: buildHandlers,
  jobs: buildJobs,
}).catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Gagal menyalakan billing-service:', err);
  process.exit(1);
});
