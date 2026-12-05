'use strict';

const { ERROR_CODES } = require('@arkela/contracts');
const { AppError } = require('../../errors');

function notFound() {
  return (req, _res, next) => next(new AppError('ROUTE_NOT_FOUND', `Endpoint ${req.method} ${req.path} tidak ditemukan.`));
}

/** Ubah semua error menjadi format standar { error: { code, message, details, request_id } }. */
function errorHandler() {
  // eslint-disable-next-line no-unused-vars
  return (err, req, res, _next) => {
    let e = err;
    if (!(e instanceof AppError)) {
      if (e && e.type === 'entity.parse.failed') e = new AppError('BAD_REQUEST', 'Body JSON tidak valid.');
      else if (e && e.code && ERROR_CODES[e.code]) e = new AppError(e.code, e.message, e.details);
      else if (e && e.code === '23505') e = new AppError('CONFLICT', 'Data duplikat.', { constraint: e.constraint });
      else if (e && e.code === '23P01') e = new AppError('SCHEDULE_CONFLICT', undefined, { constraint: e.constraint });
      else if (e && e.code === '23503') e = new AppError('BAD_REQUEST', 'Referensi data tidak ditemukan.', { constraint: e.constraint });
      else e = new AppError('INTERNAL_ERROR');
    }
    const log = req.log || req.app.locals.logger;
    if (e.status >= 500 && e.code !== 'NOT_IMPLEMENTED') log.error({ err }, 'request gagal');
    else log.debug({ code: e.code }, 'request ditolak');
    res.status(e.status).json({ error: { code: e.code, message: e.message, details: e.details, request_id: req.id } });
  };
}

module.exports = { notFound, errorHandler };
