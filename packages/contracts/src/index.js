'use strict';

/**
 * @arkela/contracts — kontrak bersama antar-service.
 * Isi: registry service, peran & izin, katalog event, kode galat,
 * mesin status, dan tabel routing gateway.
 * Paket ini TIDAK boleh berisi logika bisnis service tertentu.
 */
module.exports = {
  ...require('./services'),
  ...require('./roles'),
  ...require('./errors'),
  ...require('./events'),
  ...require('./statuses'),
  ...require('./gateway-routes'),
};
