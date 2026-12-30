'use strict';

const { EVENTS } = require('@arkela/contracts');
const { errors } = require('@arkela/common');
const telegram = require('./telegram');
function messages(type, d) {
  switch (type) {
    case EVENTS.SESSION_CHECKED_IN:
      return d.mode === 'home_visit' ? [['N-02', 'Tentor tiba', [d.checked_in_at]]] : [];
    case EVENTS.SESSION_REPORTED:
      return d.students.map((s) =>
        s.attendance === 'absent'
          ? ['N-04', 'Siswa tidak hadir', [s.student_id, d.starts_at]]
          : ['N-03', 'Laporan belajar', [s.student_id, d.starts_at, s.understanding_score ?? '-', s.note_for_parent || '-']],
      );
    case EVENTS.INVOICE_ISSUED:
      return [['N-06', 'Tagihan baru', [d.number, d.total, d.due_date, d.pay_url || '-']]];
    case EVENTS.INVOICE_OVERDUE:
      return [['N-07', 'Pengingat tagihan', [d.number, d.days_overdue]]];
    case EVENTS.INVOICE_PAID:
      return [['N-08', 'Pembayaran diterima', [d.number, d.receipt_id || '-']]];
    default:
      return [];
  }
}
// Isi notifikasi in-app berupa kalimat. Parameter WhatsApp tetap memakai `values` sesuai templat.
const format = (options) => (value) => new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', ...options }).format(new Date(value));
const tanggal = format({ day: 'numeric', month: 'short', year: 'numeric' });
const jam = format({ hour: '2-digit', minute: '2-digit' });
const rupiah = (value) => `Rp ${Number(value).toLocaleString('id-ID')}`;
function sentence(code, values) {
  if (code === 'N-02') return `Tentor tiba pada ${tanggal(values[0])} pukul ${jam(values[0])} WIB.`;
  if (code === 'N-03') {
    const [, startsAt, score, note] = values;
    return [
      `Laporan sesi ${tanggal(startsAt)} sudah tersedia.`,
      score === '-' ? '' : `Skor pemahaman ${score}/5.`,
      note === '-' ? '' : `Catatan tentor: ${note}`,
    ].filter(Boolean).join(' ');
  }
  if (code === 'N-04') return `Siswa tidak hadir pada sesi ${tanggal(values[1])}.`;
  if (code === 'N-06') return `Tagihan ${values[0]} sebesar ${rupiah(values[1])}, jatuh tempo ${tanggal(values[2])}.`;
  if (code === 'N-07') return `Tagihan ${values[0]} sudah terlambat ${values[1]} hari.`;
  return `Pembayaran tagihan ${values[0]} sudah diterima.`;
}
exports.familyHandler =
  ({ internal }) =>
  async ({ tenant_id: t, event_id: id, type, data: d }, { client }) => {
    const items = messages(type, d);
    if (!items.length) return;
    const options = { tenantId: t };
    const family = d.family_id || (await internal.get('contract', '/internal/contracts/' + d.contract_id, options)).family_id;
    if (!family) throw errors.notFound('Keluarga');
    const link = d.family_id ? await telegram.findLink(client, t, family) : null;
    const contact =
      link?.demo && process.env.NODE_ENV !== 'production'
        ? { parent_user_id: link.parent_user_id }
        : await internal.get('masterdata', '/internal/families/' + family + '/contacts', options);
    const phone = contact.whatsapp_number || contact.phone;
    if (!contact.parent_user_id) throw errors.notFound('Akun orang tua');
    for (const [code, title, values] of items) {
      const args = [t, contact.parent_user_id, code, title, sentence(code, values), id, type === EVENTS.SESSION_REPORTED ? values[0] : null];
      const result = await client.query(
        `INSERT INTO notifications(tenant_id,user_id,code,title,body,source_event_id,student_id) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING id`,
        args,
      );
      if (!result.rows.length) continue;
      if (link) {
        if (link.parent_user_id === contact.parent_user_id && (!link.demo || process.env.NODE_ENV !== 'production'))
          await telegram.queue(client, link, { tenant_id: t, event_id: id, type, data: d }, code);
        continue;
      }
      if (!phone || contact.whatsapp_opt_in !== true) continue;
      const components = [{ type: 'body', parameters: values.map((value) => ({ type: 'text', text: String(value) })) }];
      await client.query(
        `INSERT INTO outbound_messages(tenant_id,notification_code,channel,recipient,recipient_user_id,template_code,variables,priority,source_event_id,student_id)
VALUES($1,$2,'whatsapp',$3,$4,$2,$5,$6,$7,$8) ON CONFLICT DO NOTHING`,
        [t, code, phone, contact.parent_user_id, JSON.stringify({ components }), type === EVENTS.SESSION_REPORTED ? 1 : 5, id, args[6]],
      );
    }
  };
