'use strict';

const { createHash } = require('node:crypto');
const { safeEqual, errors } = require('@arkela/common');
function verifySignature({ order_id, status_code, gross_amount, signature_key }) {
  const key = process.env.MIDTRANS_SIGNATURE_SECRET_KEY;
  return Boolean(
    key &&
    signature_key &&
    safeEqual(
      createHash('sha512')
        .update(order_id + status_code + gross_amount + key)
        .digest('hex'),
      signature_key,
    ),
  );
}
async function request(host, path, body) {
  const key = process.env.MIDTRANS_SERVER_KEY;
  if (!key) throw errors.of('SERVICE_UNAVAILABLE', 'Midtrans belum dikonfigurasi');
  const domain = process.env.MIDTRANS_PRODUCTION === 'true' ? 'midtrans.com' : 'sandbox.midtrans.com';
  const response = await fetch('https://' + host + '.' + domain + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Basic ' + Buffer.from(key + ':').toString('base64'),
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
    redirect: 'error',
  });
  if (!response.ok) {
    if (!body && response.status === 404) return { status_code: '404' };
    const hint = {
      401: 'Periksa Server Key dan mode Sandbox atau Production.',
      403: 'Periksa izin Snap Checkout dan Core API.',
      404: 'Transaksi belum ditemukan. Pilih metode pembayaran terlebih dahulu.',
    };
    throw errors.of('SERVICE_UNAVAILABLE', 'Midtrans HTTP ' + response.status + '. ' + (hint[response.status] || 'Permintaan gagal.'));
  }
  return response.json();
}
module.exports = {
  verifySignature,
  createSnapTransaction: (details) => request('app', '/snap/v1/transactions', { transaction_details: details }),
  getStatus: (id) => request('api', '/v2/' + encodeURIComponent(id) + '/status'),
};
