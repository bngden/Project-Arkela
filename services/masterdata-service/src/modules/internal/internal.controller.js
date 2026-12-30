'use strict';

const { asyncHandler } = require('@arkela/common');

/** Lapisan HTTP modul "internal" — User & Master Data Service. */
function createInternalController(service) {
  return {
    eligibleTutors: asyncHandler(async (req, res) => res.json(await service.eligibleTutors(req.tenantId, req.valid.query))),
    tutorSummary: asyncHandler(async (req, res) => res.json(await service.tutorSummary(req.tenantId, req.valid.params.id))),
    packageDetail: asyncHandler(async (req, res) => res.json(await service.packageDetail(req.tenantId, req.valid.params.id))),
    familyWithStudents: asyncHandler(async (req, res) => {
      const result = await service.familyWithStudents({ tenantId: req.tenantId, requestId: req.id, body: req.valid.body });
      res.status(result.created ? 201 : 200).json(result);
    }),
    familyContacts: asyncHandler(async (req, res) => res.json(await service.familyContacts(req.tenantId, req.valid.params.id))),
    familyAddress: asyncHandler(async (req, res) => res.json(await service.familyAddress(req.tenantId, req.valid.params.id))),
    tutorByUser: asyncHandler(async (req, res) => res.json(await service.tutorByUser(req.tenantId, req.valid.params.userId))),
    familiesByParent: asyncHandler(async (req, res) => res.json(await service.familiesByParent(req.tenantId, req.valid.params.userId))),
    studentsByUser: asyncHandler(async (req, res) => res.json(await service.studentsByUser(req.tenantId, req.valid.params.userId))),
  };
}

module.exports = { createInternalController };
