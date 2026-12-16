'use strict';

const { createHmac } = require('node:crypto');
const { safeEqual, errors } = require('@arkela/common');
exports.verifySignature = (raw, header) => {
  const secret = process.env.WHATSAPP_APP_SECRET;
  return Boolean(secret && raw && header && safeEqual(header, 'sha256=' + createHmac('sha256', secret).update(raw).digest('hex')));
};
exports.sendTemplate = async (to, name, language, components) => {
  const { WHATSAPP_TOKEN: token, WHATSAPP_PHONE_ID: phone, WHATSAPP_GRAPH_VERSION: version } = process.env;
  if (!token || !/^\d+$/.test(phone) || !/^v\d+\.\d+$/.test(version))
    throw errors.of('SERVICE_UNAVAILABLE', 'Konfigurasi WhatsApp belum lengkap');
  const response = await fetch('https://graph.facebook.com/' + version + '/' + phone + '/messages', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: { name, language: { code: language }, components },
    }),
  });
  if (!response.ok) throw errors.of('SERVICE_UNAVAILABLE', 'Pengiriman WhatsApp gagal');
  const body = await response.json();
  const id = body.messages?.[0]?.id;
  if (!id) throw errors.of('SERVICE_UNAVAILABLE');
  return id;
};
