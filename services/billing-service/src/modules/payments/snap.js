'use strict';

const { errors } = require('@arkela/common');
const repo = require('./payments.repository');
const midtrans = require('../../integrations/midtrans');
async function snap(c, i) {
  const active = await repo.pending(c, i);
  if (active) return active;
  const gross_amount = Number(BigInt(i.total) - BigInt(i.paid_total));
  if (!Number.isSafeInteger(gross_amount) || gross_amount <= 0) throw errors.badRequest('Nominal tidak valid');
  const order_id = i.id + '-' + (await repo.attempt(c, i));
  const { token, redirect_url } = await midtrans.createSnapTransaction({ order_id, gross_amount });
  const origin = process.env.MIDTRANS_PRODUCTION === 'true' ? 'https://app.midtrans.com' : 'https://app.sandbox.midtrans.com';
  if (!token || typeof redirect_url !== 'string' || !redirect_url.startsWith(origin + '/')) throw errors.of('SERVICE_UNAVAILABLE');
  return repo.save(c, i, order_id, gross_amount, token, redirect_url);
}
module.exports = snap;
