'use strict';

const { EVENTS } = require('@arkela/contracts');

function invoiceText(type, d, demo, tenant) {
  const lines = [demo ? 'ARKELA | DEMO • Tanpa transaksi nyata' : 'ARKELA BIMBEL', 'Invoice ' + d.number];
  if (type === EVENTS.INVOICE_ISSUED) {
    lines.push('Tagihan baru', 'Total Rp' + d.total.toLocaleString('id-ID'), 'Jatuh tempo ' + d.due_date);
    // Hanya gunakan domain tepercaya yang dikonfigurasi untuk tenant ini.
    if (
      !demo &&
      process.env.TELEGRAM_PAYMENT_TENANT === tenant &&
      URL.canParse(process.env.TELEGRAM_PAYMENT_ORIGIN) &&
      /^\/pay\/[\w-]+$/.test(d.pay_url)
    ) {
      const origin = new URL(process.env.TELEGRAM_PAYMENT_ORIGIN);
      if (origin.protocol === 'https:') lines.push('Bayar ' + origin.origin + d.pay_url);
    }
  } else if (type === EVENTS.INVOICE_OVERDUE) {
    lines.push(
      d.days_overdue < 0 ? 'Jatuh tempo besok' : d.days_overdue === 0 ? 'Jatuh tempo hari ini' : 'Terlambat ' + d.days_overdue + ' hari',
    );
  } else {
    lines.push('Pembayaran diterima • LUNAS');
    if (d.receipt_id) lines.push('Referensi kuitansi ' + d.receipt_id);
    if (d.quota_added) lines.push('Kuota bertambah ' + d.quota_added + ' sesi');
  }
  return lines.join('\n');
}

async function findLink(c, t, family) {
  return (
    await c.query("SELECT *,user_id AS parent_user_id FROM telegram_links WHERE tenant_id=$1 AND subject_id=$2 AND subject_type='family'", [
      t,
      family,
    ])
  ).rows[0];
}

async function queue(c, link, event, code) {
  const { tenant_id: t, event_id: id, type, data } = event;
  const variables = { family_id: data.family_id, bot_id: String(link.bot_id), text: invoiceText(type, data, link.demo, t) };
  if (type === EVENTS.INVOICE_ISSUED) variables.document_id = data.invoice_id;
  if (type === EVENTS.INVOICE_PAID) variables.document_id = data.receipt_id;
  if (link.demo && type === EVENTS.INVOICE_ISSUED && /^https:\/\/app\.sandbox\.midtrans\.com\/snap\/[\w/-]+$/.test(data.pay_url)) {
    variables.checkout = data.pay_url;
  }
  await c.query(
    `INSERT INTO outbound_messages(tenant_id,notification_code,channel,recipient,recipient_user_id,variables,source_event_id)
    VALUES($1,$2,'telegram',$3,$4,$5,$6) ON CONFLICT DO NOTHING`,
    [t, code, String(link.chat_id), link.parent_user_id, JSON.stringify(variables), id],
  );
}
module.exports = { findLink, queue };
