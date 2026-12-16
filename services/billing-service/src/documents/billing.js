'use strict';
const { page, date, rupiah, render } = require('./layout');
const { store } = require('./storage');

function invoiceHtml(i, items) {
  return page({
    title: 'Tagihan belajar',
    ref: i.number,
    tag: 'INVOICE',
    info: [
      ['Tanggal terbit', date(i.issue_date)],
      ['Jatuh tempo', date(i.due_date)],
      ['ID keluarga', i.family_id],
      ['Kuota paket', i.quota_sessions ? i.quota_sessions + ' sesi' : 'Tanpa kuota'],
    ],
    headers: ['Uraian', 'Jumlah', 'Harga satuan', 'Nilai'],
    rows: items.map((r) => [r.description, r.quantity, rupiah(r.unit_price), rupiah(r.amount)]),
    summary: [
      ['Subtotal', i.subtotal],
      ['Potongan', -BigInt(i.discount_total)],
    ],
    label: 'Total tagihan',
    total: i.total,
    note: 'Gunakan nomor invoice di atas sebagai referensi pembayaran. Simpan kuitansi setelah pembayaran dikonfirmasi.',
  });
}

function receiptHtml(r) {
  return page({
    title: 'Kuitansi pembayaran',
    ref: r.number,
    tag: 'LUNAS',
    info: [
      ['Referensi invoice', r.invoice_number],
      ['Tanggal pelunasan', date(r.paid_at)],
      ['Metode pembayaran', r.method === 'midtrans' ? 'Midtrans' : 'Transfer manual'],
      ['ID keluarga', r.family_id],
    ],
    headers: ['Rincian pembayaran', 'Nominal'],
    rows: [
      ['Pembayaran sebelumnya', rupiah(BigInt(r.total) - BigInt(r.amount))],
      ['Pelunasan', rupiah(r.amount)],
    ],
    summary: [
      ['Total tagihan', r.total],
      ['Sisa tagihan', 0],
    ],
    label: 'Total diterima',
    total: r.total,
    note: 'Pembayaran telah dicatat di Arkela. Referensi kuitansi ' + r.id,
  });
}

async function generate(c, storage, t, id, kind) {
  const args = [t, id];
  let html;
  if (kind === 'invoices') {
    const {
      rows: [i],
    } = await c.query(
      "SELECT * FROM invoices WHERE tenant_id=$1 AND id=$2 AND number IS NOT NULL AND pdf_key IS NULL AND status<>'void' FOR UPDATE SKIP LOCKED",
      args,
    );
    if (!i) return;
    const { rows } = await c.query('SELECT * FROM invoice_items WHERE tenant_id=$1 AND invoice_id=$2 ORDER BY type,description,id', args);
    html = invoiceHtml(i, rows);
  } else {
    const {
      rows: [r],
    } = await c.query(
      `SELECT r.*,p.amount,p.paid_at,p.method,i.number AS invoice_number,i.total,i.family_id
 FROM receipts r JOIN payments p ON p.id=r.payment_id AND p.tenant_id=r.tenant_id
 JOIN invoices i ON i.id=p.invoice_id AND i.tenant_id=p.tenant_id
 WHERE r.tenant_id=$1 AND r.id=$2 AND r.pdf_key IS NULL FOR UPDATE OF r SKIP LOCKED`,
      args,
    );
    if (!r) return;
    html = receiptHtml(r);
  }
  const key = 'tenants/' + t + '/' + kind + '/' + id + '.pdf';
  await store(storage, key, await render(html));
  await c.query(
    kind === 'invoices'
      ? 'UPDATE invoices SET pdf_key=$3 WHERE tenant_id=$1 AND id=$2'
      : 'UPDATE receipts SET pdf_key=$3 WHERE tenant_id=$1 AND id=$2',
    [...args, key],
  );
}
async function run({ db, config, logger }) {
  const { rows } = await db.withSystem((c) =>
    c.query(`SELECT tenant_id,id,'invoices' AS kind,created_at FROM invoices WHERE number IS NOT NULL AND pdf_key IS NULL AND status<>'void'
 UNION ALL SELECT tenant_id,id,'receipts',issued_at FROM receipts WHERE pdf_key IS NULL ORDER BY created_at DESC LIMIT 25`),
  );
  for (const row of rows) {
    try {
      await db.withTenant(row.tenant_id, (c) => generate(c, config.storage, row.tenant_id, row.id, row.kind));
    } catch (err) {
      logger.warn({ id: row.id, error: err.message }, 'PDF tagihan akan dicoba lagi');
    }
  }
}
module.exports = { invoiceHtml, receiptHtml, run };
