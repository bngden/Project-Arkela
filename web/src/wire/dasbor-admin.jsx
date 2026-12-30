import { badge, bind, fill, listOf, repeated, setText } from './dom.jsx';
import { directory, emptyRow, jam, MODE, SESI } from './data.jsx';

// Tombol pintasan desain -> layar tujuannya.
const PINTASAN = { 'Lihat Semua': 'jadwal', Monitor: 'presensi', Jadwal: 'jadwal', Evaluasi: 'jurnal', Kontrak: 'kontrak', Tentor: 'tentor', 'Buka Bursa': 'bursa' };
const label = (button) => [...button.childNodes].filter((n) => !n.classList?.contains('material-symbols-outlined')).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim();

export default async function wireDasborAdmin(doc, { api, navigate }) {
  const today = new Date().toLocaleDateString('en-CA');
  const [dir, sessions, leads, orders, monitor, reports, subjects] = await Promise.all([
    directory(api),
    ...[`/api/v1/sessions?date=${today}&limit=100`, '/api/v1/leads?limit=100', '/api/v1/job-orders?limit=100',
      '/api/v1/attendances/monitor?limit=100', '/api/v1/attendances/reports?limit=100', '/api/v1/subjects'].map((p) => api(p).then(listOf)),
  ]);
  const open = orders.filter((o) => o.status === 'open');
  const anomalies = monitor.filter((m) => (m.check_in_anomaly_flags?.length || m.check_out_anomaly_flags?.length) && m.status !== 'reported');
  const of = (...status) => sessions.filter((s) => status.includes(s.status)).length;
  const week = Date.now() - 7 * 86400000;

  const kpi = doc.querySelector('section[aria-label="Ringkasan KPI Cabang"]');
  const [kSession, kLead, kTicket, kAnomaly] = kpi.children;
  fill(kSession, 'Sesi Hari Ini', String(sessions.length), `${of('done', 'reported')} selesai · ${of('ongoing')} berlangsung · ${of('scheduled')} terjadwal`);
  fill(kLead, 'Prospek Baru', String(leads.filter((l) => l.status === 'new').length), `+${leads.filter((l) => Date.parse(l.created_at) > week).length} dalam 7 hari`, `${leads.filter((l) => l.status === 'trial').length} dalam trial`);
  fill(kTicket, 'Tiket Bursa Terbuka', String(open.length), `${open.reduce((n, o) => n + o.applicant_count, 0)} pelamar menunggu review`);
  fill(kAnomaly, 'Anomali Presensi', String(anomalies.length), anomalies.length ? 'Perlu verifikasi segera' : 'Tidak ada yang tertunda');

  const table = doc.querySelector('section[aria-label="Ringkasan Sesi dan Presensi Hari Ini"]');
  const tbody = table.querySelector('tbody');
  const template = tbody.querySelector('tr').cloneNode(true);
  if (!sessions.length) emptyRow(tbody, 6, 'Belum ada sesi hari ini.');
  else {
    tbody.replaceChildren(...sessions.map((s) => {
      const tr = template.cloneNode(true);
      const cells = tr.querySelectorAll('td');
      fill(cells[0], jam(s.starts_at));
      fill(cells[1], dir.students(s.student_ids), dir.contract(s.contract_id)?.code);
      fill(cells[2], MODE[s.mode] || s.mode);
      fill(cells[3], dir.tutor(s.tutor_id));
      badge(cells[4].querySelector('span'), ...(SESI[s.status] || [s.status]));
      fill(cells[5], 'Lihat');
      bind(cells[5].querySelector('button'), () => navigate('/admin/jadwal'));
      return tr;
    }));
  }

  const follow = doc.querySelector('section[aria-label="Pusat Tindak Lanjut"]');
  const low = reports.filter((r) => r.understanding_score !== null && r.understanding_score < 3).length;
  const waiting = dir.contracts.filter((c) => ['open', 'tentative'].includes(c.status)).length;
  const pending = dir.tutors.filter((t) => t.status === 'pending').length;
  const items = [['Anomali Presensi', anomalies.length], ['Pengajuan Pindah', null], ['Jurnal Skor', low], ['Kontrak Menunggu', waiting], ['Verifikasi Tentor', pending]];
  for (const [label, n] of items) {
    let row = [...follow.querySelectorAll('span')].find((el) => el.textContent.includes(label));
    while (row && !row.querySelector('button')) row = row.parentElement;
    const number = row && [...row.querySelectorAll('span')].find((el) => /^\s*\d+\s*$/.test(el.textContent));
    setText(number, n === null ? '—' : n);
  }
  setText([...follow.querySelectorAll('span')].find((el) => /\d+ item/.test(el.textContent)), `${anomalies.length + low + waiting + pending} item`);

  const pipeline = doc.querySelector('section[aria-label="Pipeline Prospek Cabang Saya"]');
  const active = leads.filter((l) => !['lost'].includes(l.status));
  setText([...pipeline.querySelectorAll('p')].find((p) => p.textContent.includes('prospek aktif')), `Total ${active.length} prospek aktif`);
  setText([...pipeline.querySelectorAll('span')].find((el) => el.textContent.trim() === '14'), active.length);
  for (const [label, status] of [['Baru', ['new']], ['Dihubungi', ['contacted']], ['Trial', ['trial', 'negotiation']], ['Konversi', ['converted']]]) {
    const name = [...pipeline.querySelectorAll('span')].find((el) => el.textContent.trim() === label);
    const number = name && [...name.parentElement.querySelectorAll('span')].find((el) => /^\s*\d+\s*$/.test(el.textContent));
    setText(number, leads.filter((l) => status.includes(l.status)).length);
  }

  doc.querySelectorAll('button[onclick*="showToast"]').forEach((button) => {
    const page = PINTASAN[label(button)];
    if (page) bind(button, () => navigate(`/admin/${page}`));
  });

  const tickets = doc.querySelector('section[aria-label="Tiket Bursa Order Terbaru"]');
  const rows = repeated(tickets, 'C-2051', 'C-2049');
  if (rows) {
    const named = (text = '') => subjects.reduce((out, s) => out.replaceAll(s.id, s.name), text);
    rows.set(open.slice(0, 3).map((o) => {
      const row = rows.template.cloneNode(true);
      fill(row, o.code, `${named(o.subjects_text)} · ${o.district || o.level_text}`, `${o.applicant_count} Pelamar`, 'Tetapkan');
      bind(row.querySelector('button'), () => navigate('/admin/bursa'));
      return row;
    }), 'Tidak ada tiket terbuka.');
  }
}
