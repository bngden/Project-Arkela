'use strict';

const { asyncHandler } = require('@arkela/common');

/** Lapisan HTTP modul "internal" — Identity & Access Service. */
function createInternalController(service) {
  return {
    createUser: asyncHandler(async (req, res) => {
      const result = await service.createUser({ tenantId: req.tenantId, requestId: req.id, body: req.valid.body });
      res.status(result.created ? 201 : 200).json(result);
    }),
  };
}

module.exports = { createInternalController };
