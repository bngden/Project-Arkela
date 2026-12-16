'use strict';
const { page, date, rupiah, render } = require('./layout');
const { store } = require('./storage');

function slipHtml(p, items, adjustments, profile) {
  const last = String(profile.bank_account_masked || profile.account_number_masked || '').match(/\d{4}$/);
  const refs = (ids) => ids.map((id) => id.slice(0, 8)).join(', ');
  const details = items.map((i) => [
    [
      date(i.session_starts_at) + ' · ' + i.session_id.slice(0, 8),
      i.student_ids?.length ? 'Siswa ' + refs(i.student_ids) : null,
      i.subject_ids?.length ? 'Mapel ' + refs(i.subject_ids) : null,
    ]
      .filter(Boolean)
      .join('\n'),
    i.duration_min + ' menit',
    rupiah(i.fee_amount),
    rupiah(i.transport_amount),
  ]);
  return page({
    title: 'Slip honor tentor',
    ref: date(p.period_start) + ' – ' + date(p.period_end),
    tag: 'DISETUJUI',
    info: [
      ['Tentor', profile.full_name || profile.name || p.tutor_id],
      ['Rekening tujuan', last ? '•••• ' + last[0] : 'Belum tersedia'],
      ['Sesi mengajar', p.total_sessions + ' sesi'],
      ['Tanggal persetujuan', date(p.approved_at)],
    ],
    headers: ['Tanggal dan ID sesi', 'Durasi', 'Honor', 'Transport'],
    rows: details,
    summary: [
      ['Honor mengajar', p.base_amount],
      ['Transportasi', p.transport_amount],
      ['Bonus', p.bonus_amount],
      ['Potongan', -BigInt(p.deduction_amount)],
    ],
    label: 'Honor bersih',
    total: p.total_amount,
    note:
      adjustments.map((a) => (a.type === 'bonus' ? 'Bonus' : 'Potongan') + ' ' + rupiah(a.amount) + ' — ' + a.reason).join(' · ') ||
      'Slip ini mencatat honor yang disetujui untuk periode di atas.',
  });
}

async function generate(c, storage, internal, t, id) {
  const args = [t, id];
  const {
    rows: [p],
  } = await c.query(
    `SELECT r.*,p.period_start,p.period_end,p.approved_at FROM payrolls r JOIN payroll_periods p ON p.id=r.period_id AND r.tenant_id=p.tenant_id
 WHERE r.tenant_id=$1 AND r.id=$2 AND r.status IN ('approved','transferred') AND r.slip_pdf_key IS NULL FOR UPDATE OF r SKIP LOCKED`,
    args,
  );
  if (!p) return;
  const items = await c.query(
    "SELECT * FROM payroll_items WHERE tenant_id=$1 AND payroll_id=$2 AND status='included' ORDER BY session_starts_at,id",
    args,
  );
  const adjustments = await c.query('SELECT * FROM payroll_adjustments WHERE tenant_id=$1 AND payroll_id=$2 ORDER BY created_at,id', args);
  const profile = await internal.get('masterdata', '/internal/tutors/' + p.tutor_id, { tenantId: t });
  const key = 'tenants/' + t + '/payslips/' + id + '.pdf';
  await store(storage, key, await render(slipHtml(p, items.rows, adjustments.rows, profile)));
  await c.query('UPDATE payrolls SET slip_pdf_key=$3 WHERE tenant_id=$1 AND id=$2', [...args, key]);
}
async function run({ db, config, internal, logger }) {
  const { rows } = await db.withSystem((c) =>
    c.query("SELECT tenant_id,id FROM payrolls WHERE status IN ('approved','transferred') AND slip_pdf_key IS NULL ORDER BY id LIMIT 25"),
  );
  for (const row of rows) {
    try {
      await db.withTenant(row.tenant_id, (c) => generate(c, config.storage, internal, row.tenant_id, row.id));
    } catch (err) {
      logger.warn({ id: row.id, error: err.message }, 'Slip akan dicoba lagi');
    }
  }
}
module.exports = { slipHtml, run, generate };
