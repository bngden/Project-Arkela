'use strict';

const { asyncHandler, branchScope } = require('@arkela/common');
const { ROLES } = require('@arkela/contracts');
const service = require('./sessions.service');

/**
 * Lapisan HTTP modul "sessions" — Scheduling Service.
 * Baca req.valid / req.params / req.auth, panggil service, kirim respons JSON.
 * Jangan menulis SQL atau logika bisnis di sini. Bungkus handler dengan asyncHandler().
 */
function buildController(deps) {
  return {
    calendar: asyncHandler(async (req, res) => {
      const result = await service.listCalendarSessions(deps, {
        tenantId: req.tenantId, filters: req.valid.query, branchIds: branchScope(req),
        actor: req.auth, requestId: req.id,
      });
      res.json(result);
    }),
    tutorCalendar: asyncHandler(async (req, res) => {
      const result = await service.listTutorSessions(deps, {
        tenantId: req.tenantId, userId: req.auth.userId, filters: req.valid.query, requestId: req.id,
      });
      res.json(result);
    }),
    detail: asyncHandler(async (req, res) => {
      const result = await service.getSessionDetail(deps, {
        tenantId: req.tenantId, sessionId: req.valid.params.id,
        actor: { userId: req.auth.userId, roles: req.auth.roles }, branchIds: branchScope(req), requestId: req.id,
      });
      res.json(result);
    }),
    reschedule: asyncHandler(async (req, res) => {
      const result = await service.rescheduleSession(deps, {
        tenantId: req.tenantId, sessionId: req.valid.params.id, input: req.valid.body,
        changedBy: req.auth.userId, branchIds: branchScope(req), requestId: req.id,
      });
      res.json(result);
    }),
    substitute: asyncHandler(async (req, res) => {
      const result = await service.substituteSession(deps, {
        tenantId: req.tenantId, sessionId: req.valid.params.id, input: req.valid.body,
        changedBy: req.auth.userId, branchIds: branchScope(req), requestId: req.id,
      });
      res.json(result);
    }),
    cancel: asyncHandler(async (req, res) => {
      const result = await service.cancelSession(deps, {
        tenantId: req.tenantId, sessionId: req.valid.params.id, reason: req.valid.body.reason,
        changedBy: req.auth.userId, branchIds: branchScope(req), requestId: req.id,
      });
      res.json(result);
    }),
    createRequest: asyncHandler(async (req, res) => {
      const role = req.auth.roles.includes(ROLES.TUTOR) ? ROLES.TUTOR : ROLES.PARENT;
      const result = await service.createRescheduleRequest(deps, {
        tenantId: req.tenantId, input: req.valid.body, userId: req.auth.userId, role, requestId: req.id,
      });
      res.status(201).json(result);
    }),
    listRequests: asyncHandler(async (req, res) => {
      const result = await service.listRescheduleRequests(deps, {
        tenantId: req.tenantId, filters: req.valid.query, actor: req.auth, branchIds: branchScope(req),
      });
      res.json(result);
    }),
    decideRequest: asyncHandler(async (req, res) => {
      const result = await service.decideRescheduleRequest(deps, {
        tenantId: req.tenantId, id: req.valid.params.id,
        decision: req.valid.body.decision, reason: req.valid.body.reason,
        substituteTutorId: req.valid.body.substitute_tutor_id,
        decidedBy: req.auth.userId, branchIds: branchScope(req), requestId: req.id,
      });
      res.json(result);
    }),
  };
}

module.exports = { buildController };
