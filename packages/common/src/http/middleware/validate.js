'use strict';

const { errors } = require('../../errors');

/**
 * Validasi input dengan skema zod. Hasil yang sudah bersih ada di req.valid.
 *   router.post('/x', validate({ body: schema }), handler)
 */
function validate({ body, query, params } = {}) {
  return (req, _res, next) => {
    const out = {};
    const issues = [];
    for (const [part, schema] of Object.entries({ body, query, params })) {
      if (!schema) continue;
      const r = schema.safeParse(req[part]);
      if (r.success) out[part] = r.data;
      else issues.push(...r.error.issues.map((i) => ({ in: part, path: i.path.join('.'), message: i.message })));
    }
    if (issues.length) return next(errors.validation({ issues }));
    req.valid = out;
    next();
  };
}

module.exports = { validate };
