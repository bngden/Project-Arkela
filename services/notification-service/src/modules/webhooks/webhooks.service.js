'use strict';

const repo = require('./webhooks.repository');
const { errors } = require('@arkela/common');

const { safeEqual } = require('@arkela/common');
const { verifySignature } = require('../../integrations/whatsapp');
exports.challenge = (q) => {
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!token || !safeEqual(token, q['hub.verify_token'])) throw errors.forbidden();
  return q['hub.challenge'];
};
exports.receive = async ({ db }, req) => {
  if (!verifySignature(req.rawBody, req.get('X-Hub-Signature-256'))) throw errors.of('INVALID_SIGNATURE');
  await repo.save(db, req.body);
  return { ok: true };
};
