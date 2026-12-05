'use strict';

const { errors } = require('../../errors');

/**
 * Penanda endpoint yang BELUM dikerjakan. Merespons 501 dengan ID tugas
 * (lihat task/<service>/05-tugas.md). Ganti dengan controller asli saat mengerjakan tugasnya.
 */
function notImplemented(taskId) {
  const fn = (_req, _res, next) => next(errors.notImplemented(taskId));
  fn.notImplemented = true;
  fn.taskId = taskId;
  return fn;
}

/** Penanda handler event yang belum dikerjakan (event dilewati + log peringatan). */
function notImplementedHandler(taskId) {
  const fn = async () => {};
  fn.notImplemented = true;
  fn.taskId = taskId;
  return fn;
}

/** Penanda job terjadwal yang belum dikerjakan (tidak dijalankan). */
function notImplementedJob(taskId) {
  return notImplementedHandler(taskId);
}

module.exports = { notImplemented, notImplementedHandler, notImplementedJob };
