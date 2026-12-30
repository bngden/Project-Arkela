import { bind, byText, fill, listOf, setText, tanggal } from './dom.jsx';
import { jam, MODE, SESI } from './data.jsx';
import { kalender } from './keluarga.jsx';
import { logout, publicPost, saveSession } from '../lib/api.jsx';

let dipilih;
const HARI_PANJANG = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const note = (doc, text) => Object.assign(doc.createElement('p'), { textContent: text, className: 'p-3 text-text-secondary' });
const hide = (el) => { if (el) el.style.display = 'none'; };
const section = (doc, name) => doc.querySelector(`section[aria-label="${name}"]`);
const urut = (a, b) => a.starts_at.localeCompare(b.starts_at);
const mendatang = (sessions) => sessions.filter((s) => ['scheduled', 'ongoing'].includes(s.status) && Date.parse(s.ends_at) >= Date.now()).sort(urut);
const nilai = (v) => (v === null || v === undefined ? '—' : String(Number(v)));
const rerata = (items, key) => {
  const values = items.map((r) => r[key]).filter((v) => v !== null && v !== undefined).map(Number);
  return values.length ? (values.reduce((a, b) => a + b, 0) / values.length).toLocaleString('id-ID', { maximumFractionDigits: 1 }) : '—';
};

async function sesiSaya(api) {
  const at = (days) => new Date(Date.now() + days * 86400000).toISOString();
  return listOf(await api(`/api/v1/sessions?limit=100&from=${at(-45)}&to=${at(60)}`));
}
const laporanSaya = async (api) => listOf(await api('/api/v1/families/me/reports?limit=50'));

export async function beranda(doc, { api, navigate }) {
  const [sessions, reports] = await Promise.all([sesiSaya(api), laporanSaya(api)]);
  const open = (s) => { dipilih = s.id; navigate('/belajar/sesi'); };

  const next = mendatang(sessions)[0];
  const hero = section(doc, 'Sesi Berikutnya');
  const [kicker, time, dot] = hero.querySelectorAll('span');
  setText(kicker, next ? `Sesi berikutnya · ${MODE[next.mode] || next.mode}` : 'Sesi berikutnya');
  setText(time, next ? `${jam(next.starts_at)} WIB` : 'Belum ada');
  hide(dot);
  setText(hero.querySelector('h2'), next ? tanggal(next.starts_at) : 'Jadwal belum tersedia');
  setText(hero.querySelector('p'), next ? `Durasi ${Math.round((Date.parse(next.ends_at) - Date.parse(next.starts_at)) / 60000)} menit` : '');
  const status = byText(hero, 'span', 'Terjadwal');
  setText(status?.lastElementChild || status, next ? SESI[next.status]?.[0] : '—');
  const detail = byText(hero, 'button', 'Detail sesi');
  if (next) bind(detail, () => open(next)); else hide(detail);

  const summary = section(doc, 'Ringkasan Belajar');
  const [attendance, exercise] = summary.firstElementChild.children;
  const present = reports.filter((r) => r.attendance === 'present').length;
  fill(attendance, 'Kehadiran', `${present}/${reports.length}`, ' ', reports.length ? `${Math.round((present / reports.length) * 100)}% hadir` : 'Belum ada laporan');
  fill(exercise, 'Rata-rata latihan', rerata(reports, 'exercise_score'), `${rerata(reports, 'understanding_score')}/5`);

  const agenda = section(doc, 'Agenda Hari Ini');
  const row = agenda.querySelector('button').cloneNode(true);
  const host = agenda.querySelector('button').parentElement;
  const today = sessions.filter((s) => new Date(s.starts_at).toDateString() === new Date().toDateString()).sort(urut);
  host.replaceChildren(...today.map((s) => {
    const card = row.cloneNode(true);
    fill(card, jam(s.starts_at), 'Sesi les', MODE[s.mode] || s.mode, '·', SESI[s.status]?.[0] || s.status);
    bind(card, () => open(s));
    return card;
  }));
  if (!today.length) host.append(note(doc, 'Tidak ada sesi hari ini.'));

  const last = reports.find((r) => r.note_for_parent);
  const catatan = section(doc, 'Catatan Terbaru Tentor');
  setText(catatan.querySelector('h2'), last ? `Catatan · ${tanggal(last.submitted_at)}` : 'Catatan tentor');
  setText(catatan.querySelector('h2').nextElementSibling, last ? `${last.understanding_score ?? '—'}/5` : '');
  setText(catatan.querySelector('p'), last?.note_for_parent || 'Belum ada catatan.');
}

export async function jadwal(doc, { api, navigate }) {
  const sessions = await sesiSaya(api);
  const open = (s) => { dipilih = s.id; navigate('/belajar/sesi'); };
  kalender(doc, {
    sessions,
    list: section(doc, 'Daftar Agenda'),
    heading: doc.querySelector('#selected-day-heading'),
    label: () => 'Sesi les',
    open,
  });
  // "Kelas" disusun dari pola sesi mendatang per kontrak.
  const classes = section(doc, 'Daftar Kelas Aktif');
  const row = classes.firstElementChild.cloneNode(true);
  const groups = new Map();
  mendatang(sessions).forEach((s) => groups.set(s.contract_id, [...(groups.get(s.contract_id) || []), s]));
  classes.replaceChildren(...[...groups.values()].map((items) => {
    const card = row.cloneNode(true);
    const days = [...new Set(items.map((s) => HARI_PANJANG[new Date(s.starts_at).getDay()]))].join(' & ');
    fill(card, `Kelas ${MODE[items[0].mode] || items[0].mode}`, `${days} · ${jam(items[0].starts_at)} WIB`, ' ', 'Aktif');
    return card;
  }));
  if (!groups.size) classes.append(note(doc, 'Belum ada kelas dengan jadwal mendatang.'));
}

export async function sesi(doc, { api }) {
  const [sessions, reports] = await Promise.all([sesiSaya(api), laporanSaya(api)]);
  const session = sessions.find((s) => s.id === dipilih) || mendatang(sessions)[0] || sessions.at(-1);
  const main = doc.querySelector('main');
  if (!session) return main.replaceChildren(note(doc, 'Belum ada sesi.'));
  const report = reports.find((r) => r.session_id === session.id);
  const done = ['done', 'reported'].includes(session.status);
  fill(section(doc, 'Ringkasan Sesi'), SESI[session.status]?.[0] || session.status, '·', MODE[session.mode] || session.mode, 'Sesi les', `${tanggal(session.starts_at)} · ${jam(session.starts_at)}–${jam(session.ends_at)}`);
  const rows = section(doc, 'Detail Pelaksanaan').children;
  const set = (row, label, value) => { const spans = row.querySelectorAll('span'); setText(spans[0], label); setText(spans[spans.length - 1], value); };
  const HADIR = { present: 'Hadir', sick: 'Sakit', permitted: 'Izin', absent: 'Alpa' };
  hide(rows[0]); // nama tentor tidak disediakan server untuk akun siswa
  set(rows[1], 'Status absensi', report ? HADIR[report.attendance] : 'Belum dicatat');
  hide(rows[2]);
  set(rows[3], 'Durasi', `${Math.round((Date.parse(session.ends_at) - Date.parse(session.starts_at)) / 60000)} menit`);
  const lines = section(doc, 'Linimasa Status Sesi').querySelectorAll('span:not([aria-hidden])');
  const steps = [...lines].filter((el) => !el.children.length && el.textContent.trim());
  setText(steps[0], done || session.status === 'ongoing' ? 'Tentor sudah check-in' : 'Check-in tentor (menunggu)');
  setText(steps[1], session.status === 'reported' ? 'Evaluasi sudah dikirim' : 'Evaluasi setelah sesi');
  steps.slice(2).forEach((el) => hide(el.parentElement));
  hide(section(doc, 'Umpan Balik Sesi')); // server belum menerima umpan balik siswa
  return undefined;
}

export async function materi(doc, { api }) {
  const reports = await laporanSaya(api);
  const count = (key) => reports.filter((r) => r.attendance === key).length;
  const recap = section(doc, 'Rekap Kehadiran');
  setText(recap.querySelector('h2'), 'Rekap kehadiran');
  const cells = recap.querySelector('h2').parentElement.nextElementSibling.children;
  ['present', 'permitted', 'sick', 'absent'].forEach((key, i) => setText(cells[i]?.firstElementChild, String(count(key))));
  hide(section(doc, 'Grafik Nilai Latihan'));

  const history = section(doc, 'Riwayat Try Out dan Nilai');
  setText(history.querySelector('h2'), 'Riwayat Nilai');
  const row = history.querySelector('button').cloneNode(true);
  const host = history.querySelector('button').parentElement;
  host.replaceChildren(...reports.map((r) => {
    // Nilai tidak punya halaman rincian, jadi kartunya bukan tombol.
    const card = doc.createElement('div');
    card.className = row.className;
    card.append(...row.cloneNode(true).childNodes);
    fill(card, r.material_notes || 'Sesi les', tanggal(r.submitted_at), nilai(r.exercise_score), `Skor paham ${r.understanding_score ?? '—'}/5`);
    return card;
  }));
  if (!reports.length) host.append(note(doc, 'Belum ada nilai.'));

  const notes = section(doc, 'Catatan Tentor');
  const title = notes.querySelector('h2');
  const card = title.nextElementSibling.firstElementChild.cloneNode(true);
  const wrap = title.nextElementSibling;
  wrap.replaceChildren(...reports.filter((r) => r.note_for_parent).slice(0, 5).map((r) => {
    const item = card.cloneNode(true);
    fill(item, tanggal(r.submitted_at), `${r.understanding_score ?? '—'}/5`, r.note_for_parent, ' ');
    return item;
  }));
  if (!wrap.children.length) wrap.append(note(doc, 'Belum ada catatan.'));
  hide(section(doc, 'Materi Belajar')); // berkas materi belum disediakan server
}

export async function akun(doc, { api, navigate }) {
  const [me, site] = await Promise.all([api('/api/v1/me'), api('/public/v1/site').catch(() => null)]);
  const profile = section(doc, 'Profil Siswa');
  fill(profile, me.full_name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase(), me.full_name, me.email || me.phone || '—');
  const info = section(doc, 'Info Belajar').querySelector('h2').nextElementSibling;
  const [level, curriculum, school] = info.children;
  hide(level);
  hide(curriculum);
  fill(school, 'Bimbel', site?.tenant?.name || site?.name || '—');
  hide(section(doc, 'Pengingat Belajar'));
  hide(section(doc, 'Lainnya').querySelector('button')?.parentElement);
  bind(byText(doc, 'a', 'Keluar dari akun'), async () => { await logout(); navigate('/belajar/masuk'); });
}

// Masuk lewat tautan ajaib; dipakai layar masuk siswa dan keluarga.
function mintaTautan({ navigate, form, toast }, role, home) {
  form({
    title: 'Masuk dengan tautan ajaib',
    submit: 'Masuk',
    fields: [{ name: 'link', label: 'Tempel tautan atau token', required: true }],
    onSubmit: async (v) => {
      const token = v.link.includes('token=') ? v.link.split('token=')[1].split('&')[0] : v.link.trim();
      const session = await publicPost('/api/v1/auth/magic-link/consume', { token });
      if (!session.user.roles.includes(role)) return toast('Tautan ini bukan untuk akun tersebut.');
      saveSession(session, true);
      navigate(home);
      return undefined;
    },
  });
}

// Siswa: server tidak mengenal username dan PIN.
export async function masuk(doc, context) {
  const fields = doc.querySelector('form');
  hide(fields);
  setText([...doc.querySelectorAll('p')].find((p) => p.textContent.includes('PIN')), 'Masuk memakai tautan ajaib yang dikirim bimbel ke orang tua.');
  const button = byText(doc, 'button, a', 'Magic Link');
  if (fields?.contains(button)) fields.after(button);
  bind(button, () => mintaTautan(context, 'student', '/belajar'));
}

// Orang tua: OTP hanya untuk tentor, jadi isi panel OTP contoh diganti tombol tautan.
export async function masukKeluarga(doc, context) {
  let panel = byText(doc, 'button', 'Verifikasi');
  while (panel?.parentElement && !panel.textContent.includes('Nomor WhatsApp')) panel = panel.parentElement;
  const button = Object.assign(doc.createElement('button'), {
    type: 'button', textContent: 'Masuk dengan tautan ajaib', className: 'w-full mt-4 px-4 py-3 rounded-md bg-indigo-arkela text-on-indigo-arkela',
  });
  const text = note(doc, 'Masuk memakai tautan ajaib yang dikirim bimbel ke WhatsApp Anda.');
  const box = doc.createElement('div');
  box.append(text, button);
  (panel || doc.querySelector('main') || doc.body).replaceChildren(box);
  bind(button, () => mintaTautan(context, 'parent', '/keluarga'));
}
