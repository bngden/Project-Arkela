'use strict';

const swaggerUi = require('swagger-ui-express');
const spec = require('../openapi.json');

/** Swagger UI di /docs dan spesifikasi mentah di /docs/openapi.json. Jangan dipasang di production. */
function mountDocs(app) {
  app.get('/docs/openapi.json', (_req, res) => res.json(spec));
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(spec, {
    customSiteTitle: 'Arkela API Docs',
    swaggerOptions: { persistAuthorization: true, tryItOutEnabled: true, docExpansion: 'none', filter: true },
  }));
}

module.exports = { mountDocs };
