'use strict';

const { asyncHandler, branchScope, errors } = require('@arkela/common');

/** Lapisan HTTP modul "academics" — User & Master Data Service. */
function createAcademicsController(service) {
  return {
    levels: asyncHandler(async (req, res) => res.json(await service.levels(req.tenantId))),
    subjects: asyncHandler(async (req, res) => res.json(await service.subjects(req.tenantId))),
    topics: asyncHandler(async (req, res) => res.json(await service.topics(req.tenantId, req.valid.query))),
    listPackages: asyncHandler(async (req, res) => res.json(await service.listPackages(req.tenantId, req.valid.query))),
    savePackage: asyncHandler(async (req, res) => {
      const { created, package: pkg } = await service.savePackage({ tenantId: req.tenantId, requestId: req.id, body: req.valid.body });
      res.status(created ? 201 : 200).json(pkg);
    }),
    publicPackages: asyncHandler(async (req, res) => {
      if (!req.tenantId) throw errors.badRequest('Konteks tenant tidak ditemukan (akses melalui domain lembaga).');
      res.set('Cache-Control', 'public, max-age=60');
      res.json(await service.publicPackages(req.tenantId));
    }),
    listHolidays: asyncHandler(async (req, res) => {
      res.json({ data: await service.listHolidays({ tenantId: req.tenantId, scope: branchScope(req) }) });
    }),
    addHoliday: asyncHandler(async (req, res) => {
      res.status(201).json(await service.addHoliday({ tenantId: req.tenantId, requestId: req.id, body: req.valid.body, scope: branchScope(req) }));
    }),
  };
}

module.exports = { createAcademicsController };
