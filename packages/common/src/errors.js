'use strict';

const { ERROR_CODES } = require('@arkela/contracts');

/**
 * Galat aplikasi standar. Lempar AppError di service/controller;
 * errorHandler akan mengubahnya menjadi format respons SRS Bab 10.3.
 */
class AppError extends Error {
  constructor(code, message, details, status) {
    const def = ERROR_CODES[code] || ERROR_CODES.INTERNAL_ERROR;
    super(message || def.message);
    this.name = 'AppError';
    this.code = ERROR_CODES[code] ? code : 'INTERNAL_ERROR';
    this.status = status || def.status;
    this.details = details;
  }
}

const errors = {
  badRequest: (message, details) => new AppError('BAD_REQUEST', message, details),
  validation: (details, message) => new AppError('VALIDATION_ERROR', message, details),
  unauthenticated: (message) => new AppError('UNAUTHENTICATED', message),
  forbidden: (message, details) => new AppError('FORBIDDEN', message, details),
  notFound: (what = 'Data', details) => new AppError('NOT_FOUND', `${what} tidak ditemukan.`, details),
  conflict: (message, details) => new AppError('CONFLICT', message, details),
  scheduleConflict: (details) => new AppError('SCHEDULE_CONFLICT', undefined, details),
  invalidTransition: (details) => new AppError('INVALID_STATE_TRANSITION', undefined, details),
  notImplemented: (taskId) => new AppError('NOT_IMPLEMENTED', `Endpoint belum diimplementasikan (tugas ${taskId}).`, { task_id: taskId }),
  of: (code, message, details) => new AppError(code, message, details),
};

module.exports = { AppError, errors };
