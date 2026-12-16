'use strict';

const swaggerUi = require('swagger-ui-express');
const spec = require('../openapi.json');

/** Swagger UI di /docs dan spesifikasi mentah di /docs/openapi.json. Jangan dipasang di production. */
function mountDocs(app) {
  app.get('/docs/openapi.json', (_req, res) => res.json(spec));
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(spec, {
    customSiteTitle: 'Arkela API Docs',
    swaggerOptions: {
      // Dev: bila X-Tenant-Slug belum diisi, pakai tenant demo agar login tidak salah dianggap login platform.
      requestInterceptor: (req) => { if (!req.headers['X-Tenant-Slug']) req.headers['X-Tenant-Slug'] = 'demo'; return req; },
      persistAuthorization: true, tryItOutEnabled: true, docExpansion: 'none', filter: true },
  }));
}

module.exports = { mountDocs };
