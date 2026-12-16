'use strict';
const { signed } = require('./storage');
const types = { 'N-06': ['invoices', 'Invoice'], 'N-08': ['receipts', 'Kuitansi'], 'N-13': ['payslips', 'Slip-Honor'] };
exports.download = async (storage, message) => {
  const [folder, name] = types[message.notification_code];
  const id = message.variables.document_id;
  const key = 'tenants/' + message.tenant_id + '/' + folder + '/' + id + '.pdf';
  const response = await fetch(signed(storage, key), { redirect: 'error', signal: AbortSignal.timeout(8000) });
  if (response.status === 404 && Date.now() - new Date(message.created_at).getTime() < 180000) return { waiting: true };
  if (!response.ok) throw new Error('PDF belum tersedia');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.subarray(0, 5).toString() !== '%PDF-') throw new Error('Isi PDF tidak valid');
  return { bytes, name: name + '-' + id.slice(0, 8) + '.pdf' };
};
