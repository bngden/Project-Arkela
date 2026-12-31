import { badge, bind, byText, fill, listOf, NEXT, repeated, setOptions, setText, tanggal } from './dom.jsx';
import { emptyRow } from './data.jsx';

const STATUS = { trial: ['Trial', 'info'], active: ['Active', 'success'], past_due: ['Past Due', 'warning'], suspended: ['Suspended', 'danger'], terminated: ['Terminated', 'danger'] };
const PLAN = (code) => code.charAt(0).toUpperCase() + code.slice(1);

export async function wireKonsolDasbor(doc, { api, navigate }) {
  // Grafik pertumbuhan, komposisi paket, dan kesehatan layanan berisi contoh; server belum menyediakannya.
  const [, growth, health] = doc.querySelector('main').querySelectorAll(':scope section');
  if (growth) growth.style.display = 'none';
  if (health?.firstElementChild?.textContent.includes('Health Matrix')) health.firstElementChild.style.display = 'none';
  const tenants = listOf(await api('/platform/api/v1/tenants?limit=100'));
  const of = (status) => tenants.filter((t) => t.status === status);
  const metrics = doc.querySelector('section[aria-label="Ringkasan metrik platform"]');
  const card = (title, value, note) => {
    const label = [...metrics.querySelectorAll('span')].find((s) => s.textContent.trim() === title);
    let box = label?.parentElement;
    while (box && box.parentElement !== metrics) box = box.parentElement;
    if (box) fill(box, title, value, note);
  };
  card('Total Tenant Aktif', `${of('active').length} Bimbel`, `${tenants.length} terdaftar`);
  card('Trial Aktif', String(of('trial').length), 'trial');
  card('MRR', '—', 'belum tersedia');
  card('Tenant Menunggak', String(of('past_due').length), 'past_due');
  card('Total Sesi Hari Ini', '—', 'belum tersedia');

  const urgent = byText(doc, 'h2', 'Aksi Mendesak')?.closest('section') || byText(doc, 'h2', 'Aksi Mendesak')?.parentElement.parentElement;
  const rows = urgent && repeated(urgent, 'Bimbel Aksara Muda', 'LBB Pelita Ilmu');
  if (rows) {
    // Dua contoh lain (WA dan SSL) tidak punya sumber data.
    ['Template WA', 'Kendala SSL'].forEach((text) => {
      let node = byText(urgent, 'span', text);
      while (node && !node.querySelector('button')) node = node.parentElement;
      if (node && node !== urgent) node.remove();
    });
    const late = [...of('past_due'), ...of('suspended')];
    rows.set(late.map((t) => {
      const row = rows.template.cloneNode(true);
      fill(row, t.name, t.status, `Paket ${PLAN(t.plan_code)} • ${t.owner_email}`, 'Tinjau');
      bind(row.querySelector('button'), () => navigate('/konsol/tenant'));
      return row;
    }), 'Tidak ada tenant yang perlu ditindaklanjuti.');
    setText(byText(urgent, 'span', 'item membutuhkan'), `${late.length} item membutuhkan perhatian tim platform`);
    setText(byText(urgent, 'span', 'Prioritas'), `${late.length} Prioritas`);
  }
}

// TNT-01: satu panel untuk pratinjau dan pendaftaran tenant.
function wireRegistration(doc, { api, toast, reload }) {
  const drawer = doc.getElementById('onboarding-drawer-backdrop');
  const open = doc.getElementById('open-drawer-btn');
  const registration = doc.getElementById('tenant-registration');
  const slug = doc.getElementById('slug-input');
  const preview = doc.getElementById('slug-preview');
  const error = doc.getElementById('tenant-registration-error');
  const submit = registration.querySelector('[type="submit"]');
  const cancel = doc.getElementById('cancel-drawer-btn');
  const close = doc.getElementById('close-drawer-btn');
  drawer.setAttribute('data-wired', '');

  function updatePreview() {
    slug.value = slug.value.toLowerCase();
    preview.textContent = slug.value ? `${slug.value}.arkela.id` : '—';
  }
  slug.oninput = updatePreview;
  bind(open, () => {
    registration.reset();
    updatePreview();
    error.hidden = true;
    drawer.hidden = false;
    registration.elements.namedItem('name').focus();
  });
  function dismiss() {
    if (submit.disabled) return;
    drawer.hidden = true;
    open.focus();
  }
  bind(cancel, dismiss);
  bind(close, dismiss);
  drawer.onkeydown = (event) => {
    if (event.key === 'Escape') dismiss();
  };

  registration.onsubmit = async (event) => {
    event.preventDefault();
    if (submit.disabled || drawer.hidden) return;
    error.hidden = true;
    const body = {};
    for (const [key, value] of new doc.defaultView.FormData(registration)) {
      if (value.trim()) body[key] = value.trim();
    }
    if (body.owner_phone) {
      body.owner_phone = body.owner_phone.replace(/[\s()-]/g, '').replace(/^\+62/, '62').replace(/^0/, '62');
    }
    submit.disabled = cancel.disabled = close.disabled = true;
    submit.textContent = 'Mendaftarkan…';
    let tenant;
    try {
      tenant = await api('/platform/api/v1/tenants', { method: 'POST', idempotent: true, body });
    } catch (err) {
      error.textContent = err.details?.issues?.[0]?.message || err.message;
      error.hidden = false;
      return;
    } finally {
      submit.disabled = cancel.disabled = close.disabled = false;
      submit.textContent = 'Buat Tenant';
    }
    dismiss();
    toast(tenant.owner_pending ? 'Tenant terdaftar. Pembuatan akun Owner masih diproses.' : 'Tenant didaftarkan.');
    reload();
  };
}

export async function wireKonsolTenant(doc, { api, form, toast, reload }) {
  const tenants = listOf(await api('/platform/api/v1/tenants?limit=100'));
  const tbody = doc.querySelector('tbody');
  const template = tbody.querySelector('tr').cloneNode(true);
  template.removeAttribute('onclick');
  setText(byText(doc, 'span', 'LEMBAGA TERDAFTAR'), `// ${tenants.length} LEMBAGA TERDAFTAR`);
  // Bilah "Impersonation Audit Mode" bawaan desain: tombolnya tidak punya fungsi di server.
  const note = byText(doc, 'strong', 'Impersonation Audit Mode')?.closest('div.rounded-md');
  if (note) note.style.display = 'none';
  const add = byText(doc, 'span', '+ Daftarkan Tenant Baru');
  add?.previousElementSibling?.remove();
  setText(add, 'Daftarkan Tenant Baru');
  doc.querySelector('#tenant-search-input')?.setAttribute('placeholder', 'Cari lembaga, slug, atau email');
  for (const th of doc.querySelectorAll('th')) th.style.whiteSpace = 'nowrap';
  const search = doc.querySelector('#tenant-search-input');
  search.setAttribute('data-wired', '');
  const plan = doc.querySelector('select[aria-label="Filter paket langganan"]') || doc.querySelector('section[aria-label="Filter daftar tenant"] select');
  const plans = [...new Set(tenants.map((t) => t.plan_code))];
  setOptions(plan, [['', 'Semua Paket'], ...plans.map((p) => [p, PLAN(p)])]);

  const change = (t) => (!NEXT.tenant[t.status].length ? toast('Status tenant ini sudah final.') : form({
    title: `Ubah status ${t.name}`,
    note: `Status sekarang: ${STATUS[t.status][0]}`,
    danger: true,
    submit: 'Ubah Status',
    fields: [
      { name: 'status', label: 'Status baru', type: 'select', options: NEXT.tenant[t.status].map((v) => [v, STATUS[v][0]]) },
      { name: 'reason', label: 'Alasan', type: 'textarea', required: true },
    ],
    onSubmit: async (v) => {
      await api(`/platform/api/v1/tenants/${t.id}/status`, { method: 'PATCH', body: v });
      toast('Status tenant diperbarui.');
      reload();
    },
  }));

  const tabs = [...doc.querySelector('[aria-label="Filter status tenant"]').querySelectorAll('button')];
  const activeClass = tabs[0].className;
  const idleClass = tabs[1].className;
  const values = ['', ...Object.keys(STATUS)];
  let status = '';
  function render() {
    tabs.forEach((b, i) => { b.className = values[i] === status ? activeClass : idleClass; });
    const q = search.value.trim().toLowerCase();
    const shown = tenants.filter((t) => (!status || t.status === status) && (!plan.value || t.plan_code === plan.value)
      && (!q || `${t.name} ${t.slug} ${t.owner_email}`.toLowerCase().includes(q)));
    if (!shown.length) return emptyRow(tbody, 7, 'Tidak ada tenant.');
    return tbody.replaceChildren(...shown.map((t) => {
      const tr = template.cloneNode(true);
      tr.setAttribute('data-wired', '');
      const cells = tr.querySelectorAll('td');
      fill(cells[0], t.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase(), t.name, `${t.slug}.arkela.id`);
      fill(cells[1], t.owner_email, t.owner_phone || (t.owner_pending ? 'Menunggu aktivasi owner' : '—'));
      fill(cells[2], PLAN(t.plan_code));
      setText(cells[3], 'Belum tersedia');
      badge(cells[4].querySelector('span'), ...STATUS[t.status]);
      fill(cells[5], tanggal(t.created_at));
      const button = cells[6].querySelector('button');
      fill(button, 'Ubah Status');
      bind(button, () => change(t));
      return tr;
    }));
  }
  tabs.forEach((b, i) => bind(b, () => { status = values[i]; render(); }));
  search.oninput = render;
  plan.onchange = render;
  render();

  wireRegistration(doc, { api, toast, reload });
}

export async function wireKonsolPaket(doc, { api, form, toast }) {
  const tenants = listOf(await api('/platform/api/v1/tenants?limit=100'));
  // Server hanya menerima simpan paket; daftar paketnya belum bisa dibaca.
  const fields = (code = '') => [
    { name: 'code', label: 'Kode paket', required: true, value: code },
    { name: 'name', label: 'Nama paket (kosongkan bila tidak diubah)' },
    { name: 'price_monthly', label: 'Harga bulanan (Rp)', type: 'number' },
    { name: 'price_yearly', label: 'Harga tahunan (Rp)', type: 'number' },
    { name: 'max_branches', label: 'Maksimal cabang', type: 'number' },
    { name: 'max_active_tutors', label: 'Maksimal tentor aktif', type: 'number' },
    { name: 'max_active_students', label: 'Maksimal siswa aktif', type: 'number' },
  ];
  const save = (title, code) => form({
    title,
    note: 'Hanya kolom yang diisi yang dikirim.',
    fields: fields(code),
    onSubmit: async (v) => {
      const body = Object.fromEntries(Object.entries(v).filter(([, value]) => value !== '').map(([k, value]) => [k, /^(price|max)_/.test(k) ? Number(value) : value]));
      await api('/platform/api/v1/plans', { method: 'POST', body });
      toast('Paket disimpan.');
    },
  });
  const list = doc.querySelector('section[aria-label="Daftar paket langganan Arkela"]');
  list.querySelectorAll('article').forEach((article) => {
    const title = article.querySelector('h2').textContent.trim();
    const code = title.toLowerCase();
    setText(byText(article, 'span', 'Tenant Aktif'), `${tenants.filter((t) => t.plan_code === code && t.status === 'active').length} Tenant Aktif`);
    bind(byText(article, 'button', 'Edit Paket'), () => save(`Edit paket ${title}`, code));
    const toggle = article.querySelector('input');
    if (toggle) toggle.disabled = true;
  });
  const sample = byText(doc, 'span', 'Harga dan batas');
  if (sample) sample.textContent = 'Harga dan batas pada kartu masih contoh desain.';
  bind(byText(doc, 'button', 'Buat Paket Baru'), () => save('Buat Paket Baru', ''));
}

const TAGIHAN_STATUS = { draft: 'Draf', issued: 'Terbit', paid: 'Lunas', overdue: 'Jatuh tempo', void: 'Batal' };

export async function wireKonsolInvoice(doc, { api, toast, reload }) {
  const items = listOf(await api('/platform/api/v1/subscription-invoices'));
  // Ringkasan, saringan, dan panel bukti transfer berisi contoh; server belum menyediakan datanya.
  ['Ringkasan tagihan langganan', 'Filter daftar tagihan'].forEach((name) => {
    const el = doc.querySelector(`section[aria-label="${name}"]`);
    if (el) el.style.display = 'none';
  });
  const body = doc.querySelector('#invoice-table-body');
  const table = body.closest('table');
  const card = table.parentElement.parentElement;
  [...card.parentElement.children].forEach((el) => { if (el !== card) el.style.display = 'none'; });
  setText(card.querySelector('h2 + span'), `${items.length} ditampilkan`);
  setText(byText(card, 'span', 'Klik Tinjau'), 'Tandai lunas setelah transfer diverifikasi.');
  body.replaceChildren(...items.map((i) => {
    const row = doc.createElement('tr');
    [`${i.number} · ${i.tenant_name}`, `${i.period_start} s.d. ${i.period_end} · tempo ${i.due_date}`, `Rp ${i.amount.toLocaleString('id-ID')}`, '—', TAGIHAN_STATUS[i.status] || i.status]
      .forEach((text) => Object.assign(row.insertCell(), { textContent: text, className: 'py-3 px-4' }));
    const action = row.insertCell();
    if (['issued', 'overdue'].includes(i.status)) {
      const button = Object.assign(doc.createElement('button'), { type: 'button', textContent: 'Tandai Lunas', className: 'px-3 py-1.5 rounded-md bg-indigo-arkela text-on-indigo-arkela text-[12px]' });
      bind(button, async () => {
        if (!doc.defaultView.confirm(`Tandai ${i.number} lunas?`)) return;
        try {
          await api(`/platform/api/v1/subscription-invoices/${i.id}/mark-paid`, { method: 'POST' });
          toast('Tagihan ditandai lunas.');
          reload();
        } catch (err) {
          toast(err.message);
        }
      });
      action.append(button);
    }
    return row;
  }));
  if (!items.length) Object.assign(body.insertRow().insertCell(), { colSpan: 6, textContent: 'Belum ada tagihan langganan.', className: 'py-4 px-4' });
}
