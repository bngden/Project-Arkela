import { badge, bind, byText, fill, HARI, listOf, setOptions, setText, tanggal } from './dom.jsx';
import { directory, jam, MODE, rentang, SESI } from './data.jsx';
import { sessionActions } from './jadwal.jsx';
import { daftarPengajuan, kartuPengajuan, pemohon, tombolKeputusan, uraian } from './pengajuan.jsx';

const CARD = { info: 'bg-info-bg border-info/40', warning: 'bg-warning-bg border-warning/40', success: 'bg-success-bg border-success/40', danger: 'bg-danger-bg border-danger/40' };
const day = 86400000;
const iso = (d) => new Date(d).toLocaleDateString('en-CA');
const monday = (d) => {
  const start = new Date(`${iso(d)}T00:00:00`);
  return new Date(start - ((start.getDay() + 6) % 7) * day);
};

// Minggu yang dipilih bertahan saat layar dimuat ulang.
let weekOf = null;

export default async function wireJadwalAdmin(doc, context) {
  const { api, form, toast, reload } = context;
  const start = monday(weekOf || new Date());
  const range = new URLSearchParams({ from: start.toISOString(), to: new Date(+start + 7 * day).toISOString(), limit: '100' });
  const [dir, sessions, branches] = await Promise.all([
    directory(api), api(`/api/v1/sessions?${range}`).then(listOf), api('/api/v1/branches?limit=100').then(listOf),
  ]);

  const calendar = doc.querySelector('section[aria-label="Kalender Mingguan KBM"]');
  const [header, body] = calendar.children;
  [...header.children].slice(1).forEach((cell, i) => {
    const date = new Date(+start + i * day);
    fill(cell, HARI[date.getDay()], String(date.getDate()).padStart(2, '0'));
    cell.className = `py-2 px-1 border-r krem-border${iso(date) === iso(new Date()) ? ' bg-primary-tint/40' : ''}`;
  });
  setText(byText(doc, 'span', '28 Des 2026'), `${tanggal(start)} – ${tanggal(+start + 6 * day)}`);
  bind(byText(doc, 'span', `${tanggal(start)} –`)?.closest('button') || byText(doc, 'span', `${tanggal(start)} –`)?.parentElement, () => form({
    title: 'Pilih minggu',
    submit: 'Tampilkan',
    fields: [{ name: 'date', label: 'Tanggal dalam minggu', type: 'date', required: true, value: iso(start) }],
    onSubmit: async (v) => { weekOf = new Date(`${v.date}T12:00:00`); reload(); },
  }));

  const rowTemplate = body.children[0].cloneNode(true);
  const cardTemplate = body.querySelector('.rounded-md').cloneNode(true);

  const select = (label) => doc.querySelector(`select[aria-label="${label}"]`);
  const filters = ['Filter Cabang', 'Filter Tentor', 'Filter Mode', 'Filter Status'].map(select);
  setOptions(filters[0], [['', 'Semua Cabang'], ...branches.map((b) => [b.id, b.name])]);
  setOptions(filters[1], [['', 'Semua Tentor'], ...dir.tutors.map((t) => [t.id, t.full_name])]);
  setOptions(filters[2], [['', 'Semua Mode'], ...Object.entries(MODE)]);
  setOptions(filters[3], [['', 'Semua Status'], ...Object.entries(SESI).map(([v, [l]]) => [v, l])]);
  select('Filter Siswa').hidden = true;
  select('Filter Ruangan').hidden = true;
  // Hanya tampilan minggu yang tersambung.
  doc.querySelector('[aria-label="Mode Tampilan Kalender"]').hidden = true;

  const pending = await daftarPengajuan(api, 'pending');
  const aside = doc.querySelector('aside[aria-label="Detail Sesi dan Antrean Pengajuan"]');
  const panel = aside.firstElementChild;
  const decide = { api, form, toast, reload, dir };
  const empty = () => Object.assign(doc.createElement('p'), { textContent: 'Tidak ada pengajuan yang menunggu.', className: 'p-4 text-text-secondary' });
  const queue = byText(aside, 'h2', 'Antrean Pengajuan')?.closest('aside > *');
  if (queue) {
    const heading = byText(queue, 'h2', 'Antrean Pengajuan');
    setText(heading, `Antrean Pengajuan (${pending.length})`);
    queue.replaceChildren(heading, ...(pending.length ? pending.map((r) => kartuPengajuan(doc, r, decide)) : [empty()]));
  }
  const view = doc.querySelector('#requests-view');
  setText(view.querySelector('h2'), `Antrean Pengajuan Pindah Jadwal & Izin (${pending.length})`);
  const requests = view.querySelector('tbody');
  requests.replaceChildren(...pending.map((r) => {
    const row = doc.createElement('tr');
    [pemohon(r, dir), dir.contract(r.contract_id)?.code || '—', uraian(r), r.reason].forEach((text) => {
      Object.assign(row.insertCell(), { textContent: text, className: 'py-3 px-4' });
    });
    row.insertCell().append(tombolKeputusan(doc, r, decide));
    return row;
  }));
  if (!pending.length) requests.closest('table').after(empty());
  const badgeCount = doc.querySelector('#tab-requests span:last-child');
  if (badgeCount) { badgeCount.textContent = String(pending.length); badgeCount.hidden = !pending.length; }

  let selected;
  const act = sessionActions({ ...context, dir, selected: () => selected });
  act(byText(panel, 'button', 'Pindah Jadwal'), 'reschedule');
  act(byText(panel, 'button', 'Substitusi Tentor'), 'substitute');
  act(byText(panel, 'button', 'Batalkan Sesi'), 'cancel');

  const [title, details] = [byText(panel, 'p', 'JKS-2612-0042'), panel.querySelectorAll('dd')];
  const statusBadge = [...panel.querySelectorAll('span')].find((el) => el.textContent.trim() === 'Scheduled');
  function show(s) {
    selected = s;
    badge(statusBadge, SESI[s.status]?.[0] || s.status, SESI[s.status]?.[1] || 'info');
    const contract = dir.contract(s.contract_id);
    setText(title, `${contract?.code || 'Kontrak'} · ${rentang(s)}`);
    setText(details[0], dir.tutor(s.tutor_id));
    setText(details[1], dir.students(s.student_ids));
    setText(details[2], `${MODE[s.mode] || s.mode} · ${SESI[s.status]?.[0] || s.status}`);
    panel.querySelectorAll('button').forEach((b) => { b.disabled = !['scheduled', 'on_hold'].includes(s.status); });
  }

  function render() {
    const [branch, tutor, mode, status] = filters.map((f) => f.value);
    const shown = sessions.filter((s) => (!branch || s.branch_id === branch) && (!tutor || s.tutor_id === tutor) && (!mode || s.mode === mode) && (!status || s.status === status));
    const hours = [...new Set(shown.map((s) => new Date(s.starts_at).getHours()))].sort((a, b) => a - b);
    body.replaceChildren(...(hours.length ? hours : [8, 10, 14, 16]).map((hour) => {
      const row = rowTemplate.cloneNode(true);
      const [label, ...cells] = row.children;
      label.textContent = `${String(hour).padStart(2, '0')}:00`;
      cells.forEach((cell, i) => {
        const date = iso(+start + i * day);
        cell.replaceChildren(...shown.filter((s) => iso(s.starts_at) === date && new Date(s.starts_at).getHours() === hour).map((s) => {
          const card = cardTemplate.cloneNode(true);
          card.className = `p-1.5 rounded-md border flex flex-col gap-0.5 cursor-pointer ${CARD[SESI[s.status]?.[1]] || CARD.info}`;
          card.setAttribute('data-wired', '');
          card.removeAttribute('onclick');
          fill(card, dir.contract(s.contract_id)?.code, dir.students(s.student_ids), `${jam(s.starts_at)} · ${MODE[s.mode] || s.mode}`);
          card.onclick = () => show(s);
          return card;
        }));
      });
      return row;
    }));
    panel.style.display = shown.length ? '' : 'none';
    if (shown.length) show(shown[0]);
    else toast(sessions.length ? 'Tidak ada sesi yang cocok.' : 'Belum ada sesi pada minggu ini.');
  }
  filters.forEach((f) => { f.onchange = render; });
  render();
}
