import { bind, byText, fill, listOf, repeated, rupiah, setOptions, setText, tanggal } from './dom.jsx';
import { emptyRow, MODE } from './data.jsx';
import { hasRole } from '../lib/ui.jsx';

const SKEMA = { prepaid: 'Prabayar', monthly: 'Bulanan' };
const TIPE = { private: 'Privat', semi_private: 'Semi Privat', group: 'Grup' };

export default async function wireAkademikAdmin(doc, { api, form, toast, reload }) {
  const [packages, levels, subjects] = await Promise.all(['/api/v1/packages?limit=100', '/api/v1/levels', '/api/v1/subjects'].map((p) => api(p).then(listOf)));
  const tbody = doc.querySelector('#package-table-body');
  const template = tbody.querySelector('tr').cloneNode(true);
  template.removeAttribute('onclick');
  const [fSkema, fTipe, fMode] = ['#filter-skema', '#filter-tipe', '#filter-mode'].map((id) => doc.querySelector(id));
  setOptions(fSkema, [['', 'Semua Skema'], ...Object.entries(SKEMA)]);
  setOptions(fTipe, [['', 'Semua Tipe Kelas'], ...Object.entries(TIPE)]);
  setOptions(fMode, [['', 'Semua Mode'], ...Object.entries(MODE)]);
  doc.querySelector('#filter-jenjang').hidden = true;
  setText(byText(doc, 'span', 'Paket & Tarif')?.parentElement?.querySelector('span:last-child'), packages.length);

  function render() {
    const shown = packages.filter((p) => (!fSkema.value || p.billing_scheme === fSkema.value) && (!fTipe.value || p.class_type === fTipe.value) && (!fMode.value || p.mode === fMode.value));
    if (!shown.length) return emptyRow(tbody, 7, 'Belum ada paket.');
    return tbody.replaceChildren(...shown.map((p) => {
      const tr = template.cloneNode(true);
      const cells = tr.querySelectorAll('td');
      const margin = p.price_per_session - p.tutor_fee_per_session - p.transport_fee;
      fill(cells[0], `${p.name} ${p.session_duration_min} mnt`, `${TIPE[p.class_type]} · ${p.code}`);
      fill(cells[1], SKEMA[p.billing_scheme], `${p.quota_sessions} sesi`);
      fill(cells[2], MODE[p.mode] || 'Semua mode');
      fill(cells[3], rupiah(p.price_per_session));
      fill(cells[4], rupiah(p.tutor_fee_per_session));
      fill(cells[5], rupiah(p.transport_fee));
      fill(cells[6], `${rupiah(margin)} (${p.price_per_session ? Math.round((margin / p.price_per_session) * 100) : 0}%)`);
      return tr;
    }));
  }
  [fSkema, fTipe, fMode].forEach((el) => { el.onchange = render; });
  render();

  // Kalkulator margin di panel kanan.
  const [name, price, fee, transport] = ['#calc-name', '#calc-price', '#calc-fee', '#calc-transport'].map((id) => doc.querySelector(id));
  [name, price, fee, transport].forEach((el) => { el.setAttribute('data-wired', ''); el.removeAttribute('oninput'); el.value = ''; });
  const number = (el) => Number(String(el.value).replace(/\D/g, ''));
  const calculate = () => {
    const margin = number(price) - number(fee) - number(transport);
    setText(doc.querySelector('#calc-formula'), `${rupiah(number(price))} − ${rupiah(number(fee))} − ${rupiah(number(transport))}`);
    setText(doc.querySelector('#calc-margin'), `${margin < 0 ? '−' : ''}${rupiah(Math.abs(margin))} (${number(price) ? Math.round((margin / number(price)) * 100) : 0}%)`);
    const alert = doc.querySelector('#calc-negative-alert');
    alert.hidden = margin >= 0;
    alert.classList.toggle('hidden', margin >= 0);
  };
  [price, fee, transport].forEach((el) => { el.oninput = calculate; });
  calculate();

  const create = () => form({
    title: 'Buat Paket Baru',
    note: 'Perubahan harga tidak memengaruhi kontrak yang sudah berjalan.',
    fields: [
      { name: 'code', label: 'Kode paket (huruf/angka)', required: true },
      { name: 'name', label: 'Nama paket', required: true, value: name.value },
      { name: 'class_type', label: 'Tipe kelas', type: 'select', options: Object.entries(TIPE) },
      { name: 'mode', label: 'Mode', type: 'select', options: Object.entries(MODE) },
      { name: 'billing_scheme', label: 'Skema tagihan', type: 'select', options: Object.entries(SKEMA) },
      { name: 'quota_sessions', label: 'Jumlah sesi', type: 'number', required: true, value: '8' },
      { name: 'session_duration_min', label: 'Durasi (menit)', type: 'number', required: true, value: '90' },
      { name: 'price_per_session', label: 'Harga jual per sesi (Rp)', type: 'number', required: true, value: number(price) || '' },
      { name: 'tutor_fee_per_session', label: 'Honor tentor per sesi (Rp)', type: 'number', required: true, value: number(fee) || '' },
      { name: 'transport_fee', label: 'Transport per sesi (Rp)', type: 'number', value: number(transport) || '0' },
    ],
    onSubmit: async (v) => {
      const body = { ...v };
      for (const key of ['quota_sessions', 'session_duration_min', 'price_per_session', 'tutor_fee_per_session', 'transport_fee']) body[key] = Number(v[key] || 0);
      await api('/api/v1/packages', { method: 'POST', body });
      toast('Paket dibuat.');
      reload();
    },
  });
  bind(doc.querySelector('#header-cta'), create);
  bind(byText(doc, 'button', 'Simpan Paket'), create);

  const curriculum = doc.querySelector('#panel-kurikulum');
  const rows = repeated(curriculum, 'SD (Kelas', 'SMP (Kelas');
  const names = subjects.map((s) => s.name).join(' · ');
  rows?.set(levels.map((l) => {
    const row = rows.template.cloneNode(true);
    fill(row, l.name, names);
    return row;
  }), 'Belum ada jenjang.');

  // Server hanya menerima penambahan libur; daftarnya belum bisa dibaca.
  const holidays = doc.querySelector('#panel-libur');
  const entries = repeated(holidays, 'Tahun Baru', 'Cuti Bersama');
  const added = [];
  // Libur seluruh lembaga hanya boleh dibuat Owner; Admin harus memilih cabangnya.
  const branches = listOf(await api('/api/v1/branches'));
  const owner = hasRole('owner');
  const branchName = (id) => branches.find((b) => b.id === id)?.name || 'Semua Cabang';
  const showHolidays = () => entries?.set(added.map((h) => {
    const row = entries.template.cloneNode(true);
    fill(row, h.name, `${tanggal(h.date)} · ${branchName(h.branch_id)}`, 'Baru ditambahkan');
    return row;
  }), 'Daftar hari libur belum bisa ditampilkan: server belum menyediakannya.');
  showHolidays();
  bind(byText(holidays, 'button', 'Tambah Hari Libur'), () => form({
    title: 'Tambah Hari Libur',
    fields: [
      { name: 'date', label: 'Tanggal', type: 'date', required: true },
      { name: 'name', label: 'Keterangan', required: true },
      { name: 'branch_id', label: 'Cabang', type: 'select', required: !owner, options: [...(owner ? [['', 'Semua Cabang']] : []), ...branches.map((b) => [b.id, b.name])] },
    ],
    onSubmit: async (v) => {
      const body = { date: v.date, name: v.name, ...(v.branch_id && { branch_id: v.branch_id }) };
      await api('/api/v1/holidays', { method: 'POST', body });
      added.push(body);
      showHolidays();
      toast('Hari libur ditambahkan.');
    },
  }));
  const upload = byText(doc, 'button', 'Pilih Berkas Excel');
  if (upload) upload.disabled = true;
}
