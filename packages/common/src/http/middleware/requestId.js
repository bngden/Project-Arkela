'use strict';

const { uuidv7 } = require('../../ids');

/** Pakai X-Request-Id dari gateway bila ada; bila tidak, buat baru. Diteruskan ke respons. */
function requestId() {
  return (req, res, next) => {
    const incoming = req.get('X-Request-Id');
    req.id = incoming && /^[\w-]{6,80}$/.test(incoming) ? incoming : `req_${uuidv7()}`;
    res.set('X-Request-Id', req.id);
    next();
  };
}

module.exports = { requestId };
