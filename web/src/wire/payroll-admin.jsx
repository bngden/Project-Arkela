import { badge, bind, byText, fill, listOf, rupiah, setOptions, setText, tanggal } from './dom.jsx';
import { directory, emptyRow } from './data.jsx';
import { hasRole } from '../lib/ui.jsx';

const STATUS = { draft: ['Draft', 'warning'], approved: ['Disetujui', 'info'], transferred: ['Ditransfer', 'success'] };
let chosen; // periode terpilih bertahan saat layar dimuat ulang

export default async function wirePayrollAdmin(doc, { api, form, toast, reload }) {
  const [dir, periods] = await Promise.all([directory(api), api('/api/v1/payroll-periods?limit=100').then(listOf)]);
  const period = periods.find((p) => p.id === chosen) || periods[0];
  const detail = period ? await api(`/api/v1/payroll-periods/${period.id}`) : null;
  const payrolls = detail?.payrolls || [];
  const label = (p) => `${tanggal(p.period_start)} – ${tanggal(p.period_end)}`;

  const select = doc.querySelector('#payroll-period');
  select.setAttribute('data-wired', '');
  setOptions(select, periods.length ? periods.map((p) => [p.id, label(p)]) : [['', 'Belum ada periode']]);
  select.value = period?.id || '';
  select.onchange = () => { chosen = select.value; reload(); };

  // Penanda tahap mengikuti status periode terpilih.
  const steps = [...doc.querySelector('section[aria-label="Status Alur Payroll"]').querySelectorAll('p')]
    .filter((p) => /^(Draft|Ditutup|Disetujui|Sudah)/.test(p.textContent.trim()))
    .map((p) => p.parentElement.parentElement);
  if (steps.length === 4) {
    const looks = steps.slice(0, 3).map((s) => [s, ...s.querySelectorAll('*')].map((n) => n.getAttribute('class') || ''));
    const stage = !detail ? -1 : { draft: detail.closed_at ? 1 : 0, approved: 2, transferred: 3 }[detail.status];
    steps.forEach((step, i) => {
      const look = looks[i < stage ? 0 : i === stage ? 1 : 2];
      [step, ...step.querySelectorAll('*')].forEach((n, k) => { if (look[k] !== undefined) n.setAttribute('class', look[k]); });
    });
    setText(byText(steps[1], 'p', 'Tahap Saat Ini'), stage === 1 ? 'Tahap Saat Ini' : 'Menunggu persetujuan');
  }

  const summary = doc.querySelector('section[aria-label="Ringkasan Payroll"]');
  const card = (title, value, note) => {
    const p = [...summary.querySelectorAll('p')].find((el) => el.textContent.includes(title));
    if (p) fill(p.parentElement, title, value, note);
  };
  card('Estimasi Total', rupiah(payrolls.reduce((n, p) => n + Number(p.total_amount), 0)), `${payrolls.length} tentor pada periode ini`);
  card('Sesi Reported', String(payrolls.reduce((n, p) => n + p.total_sessions, 0)), 'Sesi yang sudah masuk rekap');
  card('Sesi Tertahan', '—', 'Belum tersedia dari server');
  card('Sesi Disputed', '—', 'Belum tersedia dari server');

  const close = byText(doc, 'button', 'Tutup Buku');
  if (close) close.disabled = detail?.status !== 'draft';
  bind(close, () => form({
    title: `Tutup buku ${label(detail)}`,
    note: 'Sesi terlapor sampai akhir periode direkap, lalu menunggu persetujuan Owner.',
    submit: 'Tutup Buku',
    fields: [],
    onSubmit: async () => {
      await api(`/api/v1/payroll-periods/${detail.id}/close`, { method: 'POST', body: {}, idempotent: true });
      toast('Periode direkap.');
      reload();
    },
  }));

  // Persetujuan final khusus Owner, setelah periode ditutup.
  if (close && hasRole('owner') && detail?.status === 'draft' && detail.closed_at && payrolls.length) {
    const approve = close.cloneNode(true);
    approve.disabled = false;
    setText(approve.querySelector('span:not(.material-symbols-outlined)') || approve, 'Setujui & Terbitkan Slip');
    close.after(approve);
    bind(approve, () => form({
      title: `Setujui payroll ${label(detail)}`,
      note: `${payrolls.length} tentor, total ${rupiah(payrolls.reduce((n, p) => n + Number(p.total_amount), 0))}. Slip honor terbit dan tidak bisa dibatalkan.`,
      submit: 'Setujui',
      fields: [],
      onSubmit: async () => {
        await api(`/api/v1/payroll-periods/${detail.id}/approve`, { method: 'POST', body: {}, idempotent: true });
        toast('Payroll disetujui.');
        reload();
      },
    }));
  }

  const list = doc.querySelector('section[aria-label="Daftar Payroll Tentor"]');
  const tbody = doc.querySelector('#payroll-table-body');
  const template = tbody.querySelector('tr').cloneNode(true);
  const adjust = doc.querySelector('section[aria-label="Form Penyesuaian Honor"]');
  const amount = doc.querySelector('#adj-amount');
  const reason = doc.querySelector('#adj-reason');
  const radios = [...adjust.querySelectorAll('input[name="adj-type"]')];
  [amount, reason, ...radios].forEach((el) => el.setAttribute('data-wired', ''));
  amount.value = '';
  reason.value = '';
  adjust.style.display = 'none';
  const endpoint = byText(adjust, 'span', 'POST /');
  if (endpoint) endpoint.hidden = true;
  let target;

  bind(byText(adjust, 'button', 'Simpan Penyesuaian'), async () => {
    const value = Number(String(amount.value).replace(/\D/g, ''));
    if (!value || !reason.value.trim()) return toast('Isi nominal dan alasan.');
    try {
      const type = radios.find((r) => r.checked)?.value === 'Potongan' ? 'deduction' : 'bonus';
      await api(`/api/v1/payrolls/${target.id}/adjustments`, { method: 'POST', body: { type, amount: value, reason: reason.value.trim() } });
      toast('Penyesuaian disimpan.');
      reload();
    } catch (err) {
      toast(err.message);
    }
    return undefined;
  });

  if (!payrolls.length) return emptyRow(tbody, 9, periods.length ? 'Belum ada honor direkap pada periode ini.' : 'Belum ada periode payroll.');
  tbody.replaceChildren(...payrolls.map((p) => {
    const tr = template.cloneNode(true);
    const cells = tr.querySelectorAll('td');
    const name = dir.tutor(p.tutor_id);
    fill(cells[0], name, ' ');
    fill(cells[1], String(p.total_sessions));
    fill(cells[2], rupiah(p.base_amount));
    fill(cells[3], rupiah(p.transport_amount));
    const delta = Number(p.bonus_amount) - Number(p.deduction_amount);
    const add = cells[4].querySelector('button');
    setText(cells[4].querySelector('span'), `${delta < 0 ? '−' : '+'}${rupiah(Math.abs(delta))}`);
    add.disabled = p.status !== 'draft';
    bind(add, () => {
      target = p;
      setText(doc.querySelector('#adj-title'), `Tambah Bonus / Potongan — ${name}`);
      setText(byText(adjust, 'p', 'Penyesuaian tercatat'), `Penyesuaian tercatat permanen pada log audit payroll periode ${label(detail)}.`);
      adjust.style.display = '';
      amount.focus();
    });
    fill(cells[5], rupiah(p.total_amount));
    fill(cells[6], '—');
    badge(cells[7].querySelector('span'), ...(STATUS[p.status] || [p.status]));
    fill(cells[8], 'Ditransfer per periode');
    const button = cells[8].querySelector('button');
    if (button) {
      setText(button, 'Tandai Ditransfer');
      button.disabled = detail.status !== 'approved';
      // Penandaan transfer berlaku untuk seluruh periode.
      bind(button, () => form({
        title: `Tandai periode ${label(detail)} sudah ditransfer`,
        note: 'Berlaku untuk semua tentor pada periode ini.',
        submit: 'Tandai Ditransfer',
        fields: [],
        onSubmit: async () => {
          await api(`/api/v1/payroll-periods/${detail.id}/mark-transferred`, { method: 'POST', body: {}, idempotent: true });
          toast('Periode ditandai sudah ditransfer.');
          reload();
        },
      }));
    }
    return tr;
  }));
  setText(byText(list, 'span', 'Klik'), 'Klik + Penyesuaian untuk bonus atau potongan.');
  return undefined;
}
