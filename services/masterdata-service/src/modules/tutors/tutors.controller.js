'use strict';

const { asyncHandler } = require('@arkela/common');

/** Lapisan HTTP modul "tutors" — User & Master Data Service. */
function createTutorsController(service) {
  const tenant = (req) => ({ tenantId: req.tenantId, requestId: req.id });
  return {
    list: asyncHandler(async (req, res) => res.json(await service.list(req.tenantId, req.valid.query))),
    create: asyncHandler(async (req, res) => res.status(201).json(await service.create({ ...tenant(req), body: req.valid.body }))),
    get: asyncHandler(async (req, res) => res.json(await service.get(req.tenantId, req.valid.params.id))),
    update: asyncHandler(async (req, res) => res.json(await service.update({ ...tenant(req), id: req.valid.params.id, body: req.valid.body }))),
    changeStatus: asyncHandler(async (req, res) => {
      res.json(await service.changeStatus({ ...tenant(req), id: req.valid.params.id, status: req.valid.body.status }));
    }),
    setCompetencies: asyncHandler(async (req, res) => {
      res.json(await service.setCompetencies({ ...tenant(req), id: req.valid.params.id, competencies: req.valid.body.competencies }));
    }),
    myProfile: asyncHandler(async (req, res) => res.json(await service.myProfile({ tenantId: req.tenantId, userId: req.auth.userId }))),
    setAvailabilities: asyncHandler(async (req, res) => {
      res.json(await service.setAvailabilities({
        ...tenant(req), id: req.valid.params.id, actor: { userId: req.auth.userId, roles: req.auth.roles }, body: req.valid.body,
      }));
    }),
  };
}

module.exports = { createTutorsController };
