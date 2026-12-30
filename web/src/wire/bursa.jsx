import { badge, bind, byText, fill, listOf, pick, setOptions, setText, tanggal, waktu } from './dom.jsx';

const STATUS = { open: ['Terbuka', 'info'], filled: ['Terisi', 'success'], expired: ['Kedaluwarsa', 'warning'], cancelled: ['Dibatalkan', 'danger'] };
const MODE = { home_visit: 'Home Visit', branch: 'Tatap Muka', online: 'Online' };

export default async function wireBursa(doc, { api, toast, reload }) {
  const [orders, subjects] = await Promise.all(['/api/v1/job-orders?limit=100', '/api/v1/subjects'].map((path) => api(path).then(listOf)));
  // Server mengisi subjects_text dengan ID mapel bila kontrak tidak membawa namanya.
  const named = (text = '') => subjects.reduce((out, s) => out.replaceAll(s.id, s.name), text);
  const list = doc.querySelector('section[aria-label="Daftar Tiket Bursa Order"]');
  const detail = doc.querySelector('section[aria-label^="Detail Tiket dan Pelamar"]');
  const cardTemplate = list.querySelector('article').cloneNode(true);
  cardTemplate.removeAttribute('onclick');
  const tbody = detail.querySelector('tbody');
  const rowTemplate = tbody.querySelector('tr').cloneNode(true);
  const copyButtons = [...detail.querySelectorAll('button')].filter((b) => /Salin/.test(b.textContent));
  let selected = null;
  let broadcast = '';

  copyButtons.forEach((button) => bind(button, async () => {
    if (!broadcast) return;
    try {
      await navigator.clipboard.writeText(broadcast);
      toast('Format siaran disalin.');
    } catch {
      toast('Peramban menolak menyalin; blok teksnya lalu salin manual.');
    }
  }));

  const message = (text) => {
    const tr = doc.createElement('tr');
    const td = doc.createElement('td');
    td.colSpan = 6;
    td.className = 'py-6 px-3 text-center text-text-secondary';
    td.textContent = text;
    tr.append(td);
    tbody.replaceChildren(tr);
  };

  async function show(order) {
    selected = order;
    broadcast = '';
    setText(pick(doc, '#detail-ticket-code', '#ws-code'), order.code);
    setText(pick(doc, '#detail-ticket-title', '#ws-title'), `${named(order.subjects_text)} · ${order.district || order.level_text}`);
    setText(pick(doc, '#wa-snippet', '#broadcast-text'), 'Memuat…');
    message('Memuat pelamar…');
    const [applications, text] = await Promise.all([
      api(`/api/v1/job-orders/${order.id}/applications`).then(listOf),
      api(`/api/v1/job-orders/${order.id}/broadcast-text`),
    ]);
    if (selected !== order) return;
    broadcast = named(typeof text === 'string' ? text : text.text || text.broadcast_text || '');
    setText(pick(doc, '#wa-snippet', '#broadcast-text'), broadcast);
    setText([...detail.querySelectorAll('span')].find((n) => /^\s*\d+ (kandidat|pelamar)/.test(n.textContent)), `${applications.length} pelamar ditampilkan`);
    if (!applications.length) return message('Belum ada pelamar.');
    tbody.replaceChildren(...applications.map((a) => {
      const tr = rowTemplate.cloneNode(true);
      const cells = tr.querySelectorAll('td');
      fill(cells[0], a.tutor?.full_name || 'Tentor', a.note || ' ');
      fill(cells[1], a.distance_km === null ? '—' : `${Number(a.distance_km).toLocaleString('id-ID', { maximumFractionDigits: 1 })} km`);
      fill(cells[2], a.rating === null ? '—' : `★ ${Number(a.rating).toLocaleString('id-ID')}`);
      fill(cells[3], `${a.workload_next_7_days} sesi / 7 hari`);
      // Bentrok jadwal baru diperiksa server saat penetapan.
      fill(cells[4], 'Dicek saat ditetapkan');
      const button = cells[5].querySelector('button');
      button.disabled = order.status !== 'open';
      bind(button, async () => {
        button.disabled = true;
        try {
          await api(`/api/v1/job-orders/${order.id}/assign`, { method: 'POST', body: { tutor_id: a.tutor_id } });
          toast(`${a.tutor?.full_name || 'Tentor'} ditetapkan.`);
          reload();
        } catch (err) {
          toast(err.message);
          button.disabled = false;
        }
      });
      return tr;
    }));
    return undefined;
  }

  const cards = orders.map((order) => {
    const card = cardTemplate.cloneNode(true);
    card.setAttribute('data-wired', '');
    // Urutan teks kartu: kode, status, judul, wilayah, jadwal, pelamar, waktu.
    const texts = [
      order.code, STATUS[order.status]?.[0] || order.status, `${named(order.subjects_text)} · ${order.level_text}`,
      order.district || 'Wilayah belum dicatat', `${order.schedule_preference || 'Jadwal dikoordinasikan'} · ${MODE[order.mode] || order.mode}`,
      `${order.applicant_count} pelamar`, order.status === 'open' ? `Batas ${waktu(order.apply_deadline)}` : tanggal(order.updated_at || order.created_at),
    ];
    // Kartu Admin tidak punya label status.
    if (!/Terbuka|Terisi/.test(card.textContent)) texts.splice(1, 1);
    fill(card, ...texts);
    card.onclick = () => {
      cards.forEach((c) => { c.style.outline = ''; });
      card.style.outline = '2px solid #2b3a8c';
      show(order).catch((err) => toast(err.message));
    };
    return card;
  });

  list.querySelectorAll('article').forEach((a) => a.remove());
  const empty = doc.createElement('p');
  empty.className = 'p-4 text-text-secondary';
  list.append(...cards, empty);

  const branches = listOf(await api('/api/v1/branches?limit=100'));
  const branchSelect = doc.querySelector('select:not(#branch-switcher)') || doc.createElement('select');
  setOptions(branchSelect, [['', 'Semua Cabang'], ...branches.map((b) => [b.id, b.name])]);
  const labels = byText(doc, 'button', 'Terbuka (')
    ? [['Semua', ''], ['Terbuka', 'open'], ['Terisi', 'filled'], ['Kedaluwarsa', 'expired']]
    : [['Semua', ''], ['Open', 'open'], ['Filled', 'filled'], ['Expired', 'expired'], ['Cancelled', 'cancelled']];
  const tabs = labels
    .map(([label, status]) => ({ label, status, button: byText(doc, 'button', `${label} (`) }))
    .filter((t) => t.button);
  const active = tabs.find((t) => t.status === 'open')?.button.className;
  const inactive = tabs.find((t) => t.status === '')?.button.className;
  let status = 'open';

  function render() {
    const inBranch = orders.filter((o) => !branchSelect.value || o.branch_id === branchSelect.value);
    tabs.forEach((t) => {
      setText(t.button, `${t.label} (${inBranch.filter((o) => !t.status || o.status === t.status).length})`);
      t.button.className = t.status === status ? active : inactive;
    });
    cards.forEach((card, i) => { card.hidden = !(inBranch.includes(orders[i]) && (!status || orders[i].status === status)); });
    const first = cards.find((c) => !c.hidden);
    empty.hidden = Boolean(first);
    empty.textContent = orders.length ? 'Tidak ada tiket pada saringan ini.' : 'Belum ada tiket. Terbitkan kontrak dari layar Kontrak Kelas.';
    detail.style.visibility = first ? '' : 'hidden';
    first?.click();
  }
  tabs.forEach((t) => bind(t.button, () => { status = t.status; render(); }));
  branchSelect.onchange = render;
  render();
}
