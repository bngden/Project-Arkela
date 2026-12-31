import { badge, bind, byText, listOf, setOptions, setText } from './dom.jsx';
import { directory, emptyRow, jam, MODE, rentang, SESI } from './data.jsx';
import { daftarPengajuan, kartuPengajuan } from './pengajuan.jsx';

export default async function wireJadwal(doc, { api, form, toast, reload }) {
  const day = 86400000;
  const range = new URLSearchParams({ from: new Date(Date.now() - 7 * day).toISOString(), to: new Date(Date.now() + 45 * day).toISOString(), limit: '100' });
  const [dir, sessions, branches] = await Promise.all([
    directory(api), api(`/api/v1/sessions?${range}`).then(listOf), api('/api/v1/branches?limit=100').then(listOf),
  ]);
  const filters = ['#filter-cabang', '#filter-tentor', '#filter-status'].map((id) => doc.querySelector(id));
  setOptions(filters[0], [['', 'Cabang: Semua'], ...branches.map((b) => [b.id, b.name])]);
  setOptions(filters[1], [['', 'Tentor: Semua'], ...dir.tutors.map((t) => [t.id, t.full_name])]);
  setOptions(filters[2], [['', 'Status: Semua'], ...Object.entries(SESI).map(([v, [l]]) => [v, l])]);
  const range_ = byText(doc, 'button', 'date_range');
  if (range_) range_.hidden = true;
  const pending = byText(doc, 'button', 'Pengajuan Pindah Jadwal');
  if (pending) pending.hidden = true;
  const total = byText(doc, 'p', 'Menampilkan');
  const tbody = doc.querySelector('#session-table-body');
  const template = tbody.querySelector('tr').cloneNode(true);
  template.removeAttribute('onclick');
  const aside = doc.querySelector('aside[aria-label="Panel Aksi Sesi dan Pengajuan"]');
  const panel = aside.querySelector('section');

  setText(byText(doc, 'span', 'Minggu 50'), '7 hari lalu – 45 hari ke depan');
  const calendar = doc.querySelector('#view-calendar');
  const list = doc.querySelector('#view-list');
  const week = new Date();
  week.setHours(0, 0, 0, 0);
  week.setDate(week.getDate() - (week.getDay() + 6) % 7);
  if (calendar && list) {
    for (const mode of ['calendar', 'list']) {
      bind(doc.querySelector('#btn-view-' + mode), () => {
        doc.defaultView.switchView(mode);
        render();
      });
    }
  }

  function renderWeek(rows) {
    const date = (offset) => {
      const d = new Date(week);
      d.setDate(d.getDate() + offset);
      return d;
    };
    calendar.replaceChildren();
    for (const [label, offset] of [['Minggu sebelumnya', -7], ['Minggu berikutnya', 7]]) {
      const button = Object.assign(doc.createElement('button'), { type: 'button', textContent: label, className: 'p-3 border rounded-md' });
      button.disabled = offset < 0 ? date(0) <= new Date(range.get('from')) : date(7) > new Date(range.get('to'));
      bind(button, () => { week.setDate(week.getDate() + offset); render(); });
      calendar.append(button);
    }
    let first;
    for (let i = 0; i < 7; i++) {
      const start = date(i);
      const end = date(i + 1);
      const label = start.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });
      calendar.append(Object.assign(doc.createElement('h3'), { textContent: label, className: 'p-3 font-headline' }));
      const daily = rows.filter((s) => new Date(s.starts_at) >= start && new Date(s.starts_at) < end)
        .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
      if (!daily.length) calendar.append(doc.createTextNode('—'));
      for (const session of daily) {
        first ??= session;
        const button = Object.assign(doc.createElement('button'), {
          type: 'button', className: 'block p-3 border rounded-md',
          textContent: [jam(session.starts_at), dir.tutor(session.tutor_id), dir.students(session.student_ids),
            SESI[session.status]?.[0] || session.status].join(' · '),
        });
        bind(button, () => show(session));
        calendar.append(button);
      }
    }
    panel.style.display = first ? '' : 'none';
    if (first) show(first);
  }

  const queue = doc.querySelector('#reschedule-queue-card');
  queue.querySelectorAll('article, p').forEach((el) => el.remove());
  const requests = await daftarPengajuan(api, 'pending');
  setText(doc.querySelector('#queue-count-text'), String(requests.length));
  queue.append(...requests.map((r) => kartuPengajuan(doc, r, { api, form, toast, reload, dir })));
  if (!requests.length) queue.append(Object.assign(doc.createElement('p'), { textContent: 'Tidak ada pengajuan yang menunggu.', className: 'p-3 text-[12px] text-text-secondary' }));

  let selected;
  function show(s) {
    selected = s;
    const contract = dir.contract(s.contract_id);
    const family = contract && dir.family(contract.family_id);
    setText(doc.querySelector('#detail-code-time'), `${contract?.code || 'Kontrak'} · ${rentang(s)}`);
    badge(doc.querySelector('#detail-status-badge'), ...(SESI[s.status] || [s.status]));
    setText(doc.querySelector('#detail-tentor'), dir.tutor(s.tutor_id));
    setText(doc.querySelector('#detail-siswa'), dir.students(s.student_ids));
    setText(doc.querySelector('#detail-mode'), MODE[s.mode] || s.mode);
    setText(doc.querySelector('#detail-location'), s.mode === 'home_visit' ? family?.addresses?.[0]?.address_text : s.mode === 'online' ? contract?.meeting_url : 'Ruang cabang');
    panel.querySelectorAll('button').forEach((b) => { b.disabled = !['scheduled', 'on_hold'].includes(s.status); });
  }

  const toRow = (s) => {
    const tr = template.cloneNode(true);
    tr.setAttribute('data-wired', '');
    const cells = tr.querySelectorAll('td');
    const contract = dir.contract(s.contract_id);
    setText(cells[0].querySelector('span'), rentang(s));
    const names = cells[1].querySelectorAll('span');
    setText(names[0], contract?.code);
    setText(names[1], dir.students(s.student_ids));
    setText(cells[2].querySelector('span'), MODE[s.mode] || s.mode);
    setText(cells[3].querySelector('span'), dir.tutor(s.tutor_id));
    badge(cells[4].querySelector('span'), ...(SESI[s.status] || [s.status]));
    bind(cells[5].querySelector('button'), () => show(s));
    tr.onclick = () => show(s);
    return tr;
  };
  function render() {
    const [branch, tutor, status] = filters.map((f) => f.value);
    const rows = sessions.filter((s) => (!branch || s.branch_id === branch) && (!tutor || s.tutor_id === tutor) && (!status || s.status === status));
    setText(total, `Menampilkan ${rows.length} sesi`);
    if (calendar && list && !calendar.hidden) return renderWeek(rows);
    panel.style.display = rows.length ? '' : 'none';
    if (!rows.length) return emptyRow(tbody, 6, sessions.length ? 'Tidak ada sesi yang cocok.' : 'Belum ada sesi. Sesi muncul setelah jadwal kontrak dikunci.');
    tbody.replaceChildren(...rows.map(toRow));
    return show(rows[0]);
  }
  filters.forEach((f) => { f.onchange = render; });
  render();

  const act = sessionActions({ api, form, toast, reload, dir, selected: () => selected });
  act(byText(panel, 'button', 'Pindah Jadwal'), 'reschedule');
  act(byText(panel, 'button', 'Substitusi Tentor'), 'substitute');
  act(byText(panel, 'button', 'Batalkan Sesi'), 'cancel');
}

// Aksi sesi yang sama dipakai layar Owner dan Admin.
export function sessionActions({ api, form, toast, reload, dir, selected }) {
  const send = async (path, body, message) => {
    await api(`/api/v1/sessions/${selected().id}/${path}`, { method: 'POST', body, idempotent: true });
    toast(message);
    reload();
  };
  const specs = {
    reschedule: () => ({
      title: 'Pindah jadwal sesi',
      note: `${rentang(selected())} · bentrok diperiksa server`,
      submit: 'Pindahkan',
      fields: [
        { name: 'date', label: 'Tanggal baru', type: 'date', required: true },
        { name: 'time', label: 'Jam mulai baru', type: 'time', required: true, value: jam(selected().starts_at).replace('.', ':') },
        { name: 'reason', label: 'Alasan', type: 'textarea', required: true },
      ],
      onSubmit: (v) => send('reschedule', { proposed_starts_at: new Date(`${v.date}T${v.time}`).toISOString(), reason: v.reason }, 'Sesi dipindah.'),
    }),
    substitute: () => ({
      title: 'Substitusi tentor',
      note: 'Hanya untuk sesi ini.',
      submit: 'Ganti Tentor',
      fields: [
        { name: 'tutor_id', label: 'Tentor pengganti', type: 'select', required: true, options: dir.tutors.filter((t) => t.status === 'approved' && t.id !== selected().tutor_id).map((t) => [t.id, t.full_name]) },
        { name: 'reason', label: 'Alasan', type: 'textarea' },
      ],
      onSubmit: (v) => send('substitute', { tutor_id: v.tutor_id, ...(v.reason && { reason: v.reason }) }, 'Tentor diganti.'),
    }),
    cancel: () => ({
      title: 'Batalkan sesi?',
      note: rentang(selected()),
      submit: 'Batalkan Sesi',
      danger: true,
      fields: [{ name: 'reason', label: 'Alasan', type: 'textarea', required: true }],
      onSubmit: (v) => send('cancel', { reason: v.reason }, 'Sesi dibatalkan.'),
    }),
  };
  return (button, kind) => bind(button, () => form(specs[kind]()));
}
