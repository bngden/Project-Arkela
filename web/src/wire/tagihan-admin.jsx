import { badge, bind, byText, fill, listOf, rupiah, setOptions, setText, tanggal, TONE, waktu } from './dom.jsx';
import { directory, emptyRow } from './data.jsx';
import { bukaDokumen } from './dokumen-tagihan.jsx';

const STATUS = { draft: ['Draft', 'info'], issued: ['Issued', 'warning'], partially_paid: ['Partially Paid', 'warning'], paid: ['Paid', 'success'], overdue: ['Overdue', 'danger'], void: ['Void', 'danger'] };
const ITEM = [['package', 'Paket'], ['registration', 'Pendaftaran'], ['transport', 'Transport'], ['module', 'Modul'], ['penalty', 'Denda'], ['discount', 'Diskon'], ['other', 'Lainnya']];

export default async function wireTagihanAdmin(doc, { api, form, toast, reload }) {
  const [dir, invoices, families, branches] = await Promise.all([
    directory(api), api('/api/v1/invoices?limit=100').then(listOf),
    api('/api/v1/families?limit=100').then(listOf), api('/api/v1/branches?limit=100').then(listOf),
  ]);
  const family = (id) => dir.family(id)?.name || families.find((f) => f.id === id)?.name || 'Keluarga';
  let busy = false;
  const run = async (request, message) => {
    if (!selected || busy) return;
    busy = true;
    drawer.inert = true;
    try {
      await request();
      toast(message);
      reload();
    } catch (err) {
      busy = false;
      drawer.inert = false;
      toast(err.message);
    }
  };

  const panel = doc.querySelector('#panel-invoices');
  const card = (label, list, note) => {
    const p = [...panel.querySelectorAll('p')].find((el) => el.textContent.trim().startsWith(label));
    if (p) fill(p.parentElement, label, rupiah(list.reduce((n, i) => n + Number(i.total), 0)), note(list.length));
  };
  const month = new Date().toISOString().slice(0, 7);
  card('Tagihan Bulan Ini', invoices.filter((i) => !['draft', 'void'].includes(i.status) && i.created_at.startsWith(month)), (n) => `${n} invoice diterbitkan bulan ini`);
  card('Menunggu Bayar (Issued)', invoices.filter((i) => i.status === 'issued'), (n) => `${n} invoice aktif menunggu pelunasan`);
  card('Jatuh Tempo (Overdue)', invoices.filter((i) => i.status === 'overdue'), (n) => `${n} invoice melewati batas waktu`);
  card('Lunas (Paid)', invoices.filter((i) => i.status === 'paid'), (n) => `${n} invoice telah terverifikasi`);
  setText(doc.querySelector('#tab-btn-invoices span:not(.material-symbols-outlined)'), `Invoice & Pembayaran (${invoices.length})`);

  const tbody = doc.querySelector('#invoice-table-body');
  const template = tbody.querySelector('tr').cloneNode(true);
  template.removeAttribute('onclick');
  template.removeAttribute('id');
  const drawer = doc.querySelector('#drawer-inv-no').closest('aside');
  const lines = doc.querySelector('#drawer-line-items');
  const amount = doc.querySelector('#payment-amount');
  const bank = doc.querySelector('#payment-bank');
  const date = doc.querySelector('#payment-date');
  [amount, bank, date].forEach((el) => el.setAttribute('data-wired', ''));
  setOptions(bank, [['BCA', 'BCA'], ['Mandiri', 'Mandiri'], ['BNI', 'BNI'], ['BRI', 'BRI']]);
  // Berkas bukti unggahan orang tua belum tersedia lewat API.
  const staticTotal = doc.querySelector('#drawer-total');
  if (staticTotal) staticTotal.parentElement.style.display = 'none';
  const proof = doc.querySelector('#drawer-proof-file')?.closest('div.justify-between');
  if (proof) proof.style.display = 'none';
  const uploader = byText(drawer, 'span', 'Unggahan Orang Tua');
  if (uploader) uploader.style.display = 'none';
  const pdf = drawer.querySelector('button[aria-label="Unduh PDF"]');
  const issue = doc.querySelector('#btn-issue-invoice');
  const pay = byText(drawer, 'button', 'Verifikasi Pembayaran');
  const voidButton = byText(drawer, 'button', 'Void Invoice');
  const hint = doc.querySelector('#drawer-edit-hint');
  const receipt = doc.createElement('button');
  receipt.type = 'button';
  receipt.className = pay.className;
  receipt.textContent = 'Buka Kuitansi PDF';
  pay.before(receipt);
  // Desain statis memberi warna nonaktif permanen pada Terbitkan dan warna aktif pada Void.
  const issueOff = issue.className;
  const issueOn = pay.className;
  let selected;
  let selection = 0;

  bind(pdf, () => bukaDokumen(api, toast, selected.id));
  bind(receipt, () => bukaDokumen(api, toast, selected.id, true));
  bind(issue, () => {
    const branch = branches.find((b) => b.id === selected.branch_id);
    if (!selected.contract_id && !branch) return toast('Cabang invoice tidak ditemukan.');
    const body = selected.contract_id ? {} : { branch_code: branch.code };
    return run(() => api(`/api/v1/invoices/${selected.id}/issue`, { method: 'POST', body }), 'Invoice diterbitkan.');
  });
  bind(pay, () => {
    const input = amount.value.trim().replace(/^Rp\s*/i, '');
    if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(input)) return toast('Masukkan nominal rupiah tanpa desimal.');
    const value = Number(input.replaceAll('.', ''));
    if (!value || value > selected.total - selected.paid_total || !date.value) return toast('Periksa nominal dan tanggal bayar.');
    return run(() => api(`/api/v1/invoices/${selected.id}/payments`, {
      method: 'POST', idempotent: true,
      body: { amount: value, paid_at: new Date(`${date.value}T12:00:00`).toISOString(), bank_name: bank.value },
    }), 'Pembayaran dicatat.');
  });
  bind(voidButton, () => form({
    title: `Void ${selected.number || 'invoice draft'}`,
    submit: 'Void Invoice',
    danger: true,
    fields: [{ name: 'reason', label: 'Alasan', type: 'textarea', required: true }],
    onSubmit: async (v) => {
      await api(`/api/v1/invoices/${selected.id}/void`, { method: 'POST', body: { reason: v.reason } });
      toast('Invoice di-void.');
      reload();
    },
  }));
  if (hint) {
    hint.setAttribute('data-wired', '');
    hint.style.cursor = 'pointer';
    hint.onclick = () => selected.status === 'draft' && form({
      title: 'Tambah item tagihan',
      fields: [
        { name: 'description', label: 'Uraian', required: true },
        { name: 'type', label: 'Jenis', type: 'select', options: ITEM },
        { name: 'quantity', label: 'Jumlah', type: 'number', value: '1', required: true },
        { name: 'unit_price', label: 'Harga satuan (Rp)', type: 'number', required: true },
      ],
      onSubmit: async (v) => {
        await api(`/api/v1/invoices/${selected.id}/items`, { method: 'POST', body: { ...v, quantity: Number(v.quantity), unit_price: Number(v.unit_price) } });
        toast('Item ditambahkan.');
        reload();
      },
    });
  }

  async function show(row) {
    if (busy) return;
    const version = ++selection;
    drawer.style.display = 'none';
    const detail = await api(`/api/v1/invoices/${row.id}`);
    if (version !== selection) return;
    selected = detail;
    setText(doc.querySelector('#drawer-inv-no'), selected.number || 'Draft');
    badge(doc.querySelector('#drawer-inv-status'), ...(STATUS[selected.status] || [selected.status]));
    const contract = dir.contract(selected.contract_id);
    const head = doc.querySelector('#drawer-inv-family');
    head.textContent = `${family(selected.family_id)}${contract ? ` • Kontrak ${contract.code}` : ''}`;
    const rows = selected.items.map((i) => [`${i.description}${i.quantity > 1 ? ` (${i.quantity}×)` : ''}`, rupiah(i.amount ?? i.quantity * i.unit_price)]);
    lines.replaceChildren(...[...rows, ['Total Tagihan', rupiah(selected.total)], ['Sudah Dibayar', rupiah(selected.paid_total)]].map(([label, value]) => {
      const div = doc.createElement('div');
      div.className = 'flex justify-between gap-3';
      div.append(Object.assign(doc.createElement('span'), { textContent: label }), Object.assign(doc.createElement('span'), { textContent: value }));
      return div;
    }));
    const due = Number(selected.total) - Number(selected.paid_total);
    amount.value = due > 0 ? due : '';
    date.value = new Date().toLocaleDateString('sv-SE');
    issue.disabled = selected.status !== 'draft' || !rows.length || due <= 0;
    issue.className = issue.disabled ? issueOff : issueOn;
    issue.title = selected.status === 'draft' && !rows.length ? 'Tambahkan item terlebih dahulu' : '';
    pdf.hidden = ['draft', 'void'].includes(selected.status);
    pay.hidden = !['issued', 'partially_paid', 'overdue'].includes(selected.status);
    doc.getElementById('payment-verification').hidden = pay.hidden;
    pay.nextElementSibling.hidden = pay.hidden || !selected.quota_sessions;
    receipt.hidden = selected.status !== 'paid';
    voidButton.disabled = !['draft', 'issued', 'overdue'].includes(selected.status);
    voidButton.style.opacity = voidButton.disabled ? '0.45' : '';
    setText(hint, selected.status === 'draft' ? '+ Tambah item' : 'Hanya dapat diedit saat Draft');
    drawer.style.display = '';
  }

  const toRow = (i) => {
    const tr = template.cloneNode(true);
    tr.setAttribute('data-wired', '');
    const cells = tr.querySelectorAll('td');
    fill(cells[0], i.number || 'Draft');
    fill(cells[1], family(i.family_id), ' ');
    fill(cells[2], tanggal(i.due_date));
    fill(cells[3], rupiah(i.total));
    badge(cells[4].querySelector('span'), ...(STATUS[i.status] || [i.status]));
    tr.onclick = () => show(i).catch((err) => toast(err.message));
    return tr;
  };

  const tabs = [...doc.querySelectorAll('[aria-label="Filter status invoice"] button')];
  const activeClass = tabs[0].className;
  const idleClass = tabs[1].className;
  const values = ['', 'draft', 'issued', 'partially_paid', 'paid', 'overdue', 'void'];
  let status = '';
  function render() {
    tabs.forEach((b, index) => {
      const value = values[index];
      b.textContent = value ? `${STATUS[value][0]} (${invoices.filter((i) => i.status === value).length})` : 'Semua';
      b.className = value === status ? activeClass : idleClass;
    });
    const shown = invoices.filter((i) => !status || i.status === status);
    setText(byText(panel, 'span', 'Menampilkan'), `Menampilkan ${shown.length} tagihan`);
    selection++;
    drawer.style.display = 'none';
    if (!shown.length) return emptyRow(tbody, 5, 'Tidak ada invoice.');
    tbody.replaceChildren(...shown.map(toRow));
    return show(shown[0]).catch((err) => toast(err.message));
  }
  tabs.forEach((b, index) => bind(b, () => { status = values[index]; render(); }));
  render();

  const active = dir.contracts.filter((c) => !['cancelled', 'draft'].includes(c.status));
  bind(byText(doc, 'button', 'Buat Invoice Manual'), () => form({
    title: 'Buat Invoice Manual',
    note: 'Untuk tagihan tanpa kontrak, pilih keluarga dan cabang. Kuota sesi hanya tersedia untuk kontrak.',
    fields: [
      { name: 'contract_id', label: 'Kontrak', type: 'select', options: [['', 'Tanpa kontrak'], ...active.map((c) => [c.id, `${c.code} · ${family(c.family_id)}`])] },
      { name: 'family_id', label: 'Keluarga', type: 'select', required: true, show: (v) => !v.contract_id,
        options: [['', 'Pilih keluarga'], ...families.map((f) => [f.id, `${f.name} · ${f.primary_phone}`])] },
      { name: 'branch_id', label: 'Cabang', type: 'select', required: true, show: (v) => !v.contract_id,
        options: branches.filter((b) => b.is_active).map((b) => [b.id, b.name]) },
      { name: 'due_date', label: 'Jatuh tempo', type: 'date', required: true },
      { name: 'quota_sessions', label: 'Kuota sesi yang ditambahkan', type: 'number', value: '0', show: (v) => Boolean(v.contract_id) },
    ],
    onSubmit: async (v) => {
      const contract = dir.contract(v.contract_id);
      const target = contract ? { branch_id: contract.branch_id, family_id: contract.family_id, contract_id: contract.id }
        : { branch_id: v.branch_id, family_id: v.family_id };
      await api('/api/v1/invoices', { method: 'POST', body: { ...target, due_date: v.due_date, quota_sessions: Number(v.quota_sessions || 0) } });
      toast('Invoice draft dibuat.');
      reload();
    },
  }));

  // Buku besar kuota dibaca per kontrak dan siswa.
  const ledger = doc.querySelector('#panel-ledger tbody');
  const pairs = (await Promise.all(active.slice(0, 20).map(async (c) => {
    const students = dir.family(c.family_id)?.students?.map((s) => s.id) || [];
    return Promise.all(students.map(async (s) => {
      const result = await api(`/api/v1/quota?contract_id=${c.id}&student_id=${s}`).catch(() => null);
      return result && { contract: c, student: s, ...result };
    }));
  }))).flat().filter(Boolean);
  const entries = pairs.flatMap((p) => p.entries.map((e) => ({ ...e, pair: p }))).sort((a, b) => b.created_at.localeCompare(a.created_at));
  if (!entries.length) emptyRow(ledger, 6, 'Belum ada mutasi kuota.');
  else {
    const sample = ledger.querySelector('tr').cloneNode(true);
    ledger.replaceChildren(...entries.map((e) => {
      const tr = sample.cloneNode(true);
      const cells = tr.querySelectorAll('td');
      fill(cells[0], waktu(e.created_at));
      fill(cells[1], e.pair.contract.code, dir.students([e.pair.student]));
      fill(cells[2], e.reason || e.ref_type);
      fill(cells[3], `${e.delta > 0 ? '+' : ''}${e.delta}`);
      if (cells[3].firstElementChild) cells[3].firstElementChild.className = `px-2 py-0.5 rounded-full ${TONE[e.delta > 0 ? 'success' : 'danger']}`;
      fill(cells[4], `${e.balance_after} sesi`);
      fill(cells[5], e.pair.contract.status);
      return tr;
    }));
  }
  bind(byText(doc.querySelector('#panel-ledger'), 'button', 'Penyesuaian Kuota'), () => form({
    title: 'Penyesuaian Kuota Manual',
    fields: [
      { name: 'pair', label: 'Kontrak & siswa', type: 'select', options: active.flatMap((c) => (dir.family(c.family_id)?.students?.map((s) => s.id) || []).map((s) => [`${c.id}:${s}`, `${c.code} · ${dir.students([s])}`])) },
      { name: 'delta', label: 'Perubahan sesi (boleh negatif)', type: 'number', required: true },
      { name: 'reason', label: 'Alasan', type: 'textarea', required: true },
    ],
    onSubmit: async (v) => {
      const [contract_id, student_id] = v.pair.split(':');
      await api('/api/v1/quota/adjustments', { method: 'POST', idempotent: true, body: { contract_id, student_id, delta: Number(v.delta), reason: v.reason } });
      toast('Kuota disesuaikan.');
      reload();
    },
  }));
}
