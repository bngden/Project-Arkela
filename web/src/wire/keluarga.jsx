import { bind, byText, fill, HARI, listOf, rupiah, setText, tanggal } from './dom.jsx';
import { jam, MODE, SESI } from './data.jsx';
import { logout } from '../lib/api.jsx';
import { daftarPengajuan, STATUS, uraian } from './pengajuan.jsx';
import { bukaDokumen } from './dokumen-tagihan.jsx';

const HADIR = { present: 'Hadir', sick: 'Sakit', permitted: 'Izin', absent: 'Alpa' };

export async function perkembangan(doc, { api }) {
  let items;
  try {
    ({ items } = await api('/api/v1/families/me/reports?limit=50'));
  } catch (err) {
    // Jangan biarkan angka contoh tampil seolah data anak.
    const text = Object.assign(doc.createElement('p'), { textContent: `Perkembangan belum bisa dimuat: ${err.message}`, className: 'p-4 text-text-secondary' });
    doc.querySelector('main').replaceChildren(text);
    return;
  }
  const average = (key) => {
    const values = items.map((r) => r[key]).filter((v) => v !== null && v !== undefined).map(Number);
    return values.length ? (values.reduce((a, b) => a + b, 0) / values.length).toLocaleString('id-ID', { maximumFractionDigits: 1 }) : '—';
  };
  // Saringan anak dan mapel contoh: laporan belum bisa disaring per anak atau mapel.
  const filters = doc.querySelector('#child-filter')?.closest('button')?.parentElement;
  if (filters) filters.style.display = 'none';
  const summary = doc.querySelector('section[aria-label="Ringkasan Perkembangan"]');
  const present = items.filter((r) => r.attendance === 'present').length;
  // Angka skor paham berupa teks bebas di samping span "/5".
  const [score, exercise, attended] = summary.querySelectorAll('p:first-child');
  score.firstChild.textContent = average('understanding_score');
  exercise.textContent = average('exercise_score');
  attended.textContent = `${present}/${items.length}`;
  setText(attended.nextElementSibling, 'Kehadiran');
  const chart = doc.querySelector('section[aria-label="Grafik Nilai Latihan"]');
  if (chart) chart.style.display = 'none';

  const history = doc.querySelector('section[aria-label="Riwayat Evaluasi"]');
  const sample = history.querySelector('article').cloneNode(true);
  setText(history.querySelector('h2'), 'Riwayat Evaluasi');
  history.querySelectorAll('article').forEach((a) => a.remove());
  history.append(...items.map((r) => {
    const card = sample.cloneNode(true);
    // Nilai latihan adalah teks bebas di samping span skor, jadi tiap bagian ditulis langsung.
    const title = card.querySelector('h3');
    setText(title.previousElementSibling, tanggal(r.submitted_at));
    setText(title, r.material_notes || HADIR[r.attendance]);
    title.parentElement.nextElementSibling.textContent = `${r.exercise_score === null || r.exercise_score === undefined ? '—' : Number(r.exercise_score)} · ${r.understanding_score ?? '—'}/5`;
    card.querySelector('p').textContent = r.note_for_parent || 'Tanpa catatan.';
    card.querySelector('button')?.remove();
    return card;
  }));
  if (!items.length) history.append(Object.assign(doc.createElement('p'), { textContent: 'Belum ada evaluasi.' }));
}

const TAGIHAN = { issued: 'Menunggu', partially_paid: 'Dibayar sebagian', overdue: 'Jatuh tempo' };
const note = (doc, text) => Object.assign(doc.createElement('p'), { textContent: text, className: 'p-4 text-text-secondary' });

// Keluarga milik akun ini beserta tagihannya.
async function household(api) {
  const family = await api('/api/v1/families/me');
  const invoices = listOf(await api(`/api/v1/invoices?family_id=${family.id}&limit=100`));
  return {
    family,
    unpaid: invoices.filter((i) => TAGIHAN[i.status]).sort((a, b) => a.due_date.localeCompare(b.due_date)),
    paid: invoices.filter((i) => i.status === 'paid'),
    invoices,
  };
}

const bayar = async (api, toast, invoice) => {
  try {
    const link = await api(`/api/v1/invoices/${invoice.id}/payment-intents`, { method: 'POST', body: {}, idempotent: true });
    window.open(link.redirect_url, '_blank', 'noopener');
  } catch (err) {
    toast(err.message);
  }
};

export async function beranda(doc, { api, navigate, toast, form }) {
  let data;
  try {
    data = await household(api);
  } catch (err) {
    doc.querySelector('main').replaceChildren(note(doc, `Data keluarga belum bisa dimuat: ${err.message}`));
    return;
  }
  const { family, unpaid, invoices } = data;
  setText(doc.querySelector('header h1'), `Halo, ${family.name}`);
  setText(doc.querySelector('#child-pill-label'), family.students.map((s) => [s.full_name, s.grade].filter(Boolean).join(' · ')).join(', ') || 'Belum ada siswa');
  const badge = doc.querySelector('header a span:not([aria-hidden])');
  if (badge) badge.hidden = true;

  await sesiBerikutnya(doc, { api, navigate, toast, form });

  // Kontrak diketahui dari tagihan; kuota dibaca per kontrak dan siswa.
  const details = await Promise.all(invoices.map((i) => api(`/api/v1/invoices/${i.id}`).catch(() => null)));
  const contracts = [...new Set(details.map((d) => d?.contract_id).filter(Boolean))];
  const balances = await Promise.all(contracts.flatMap((c) => family.students.map((s) => api(`/api/v1/quota?contract_id=${c}&student_id=${s.id}`).catch(() => null))));
  const known = balances.filter(Boolean);
  const month = new Date().toISOString().slice(0, 7);
  const reports = await api('/api/v1/families/me/reports?limit=50').then((r) => r.items).catch(() => null);
  const thisMonth = (reports || []).filter((r) => r.submitted_at.startsWith(month));
  const present = thisMonth.filter((r) => r.attendance === 'present').length;

  const summary = doc.querySelector('section[aria-label="Ringkasan Kuota dan Kehadiran"]');
  const [quota, attendance] = summary.children;
  const total = known.reduce((n, q) => n + q.balance, 0);
  quota.replaceChildren(note(doc, `Sisa Kuota Sesi: ${known.length ? `${total} sesi` : '—'}`));
  const percent = thisMonth.length ? `${Math.round((present / thisMonth.length) * 100)}%` : '—';
  fill(attendance, 'Kehadiran Bulan Ini', percent, `${present} dari ${thisMonth.length} sesi hadir`);

  const due = doc.querySelector('section[aria-label="Tagihan Jatuh Tempo"]');
  const invoice = unpaid[0];
  if (invoice) {
    fill(due, 'Tagihan Jatuh Tempo', invoice.number, TAGIHAN[invoice.status], `Jatuh tempo ${tanggal(invoice.due_date)}`, rupiah(invoice.total - invoice.paid_total), 'Lihat rincian', 'Bayar Sekarang');
    bind(byText(due, 'a', 'Lihat rincian'), () => navigate('/keluarga/tagihan'));
    bind(byText(due, 'a', 'Bayar Sekarang'), () => bayar(api, toast, invoice));
  } else due.replaceChildren(note(doc, 'Tidak ada tagihan yang menunggu pembayaran.'));

  const latest = reports?.[0];
  const evaluation = doc.querySelector('section[aria-label="Evaluasi Terbaru dari Tentor"]');
  if (latest) {
    // Diisi per blok; tautan "Lihat Semua Perkembangan" dibiarkan sesuai desain.
    const [head, meta, quote] = evaluation.children;
    fill(head, 'Evaluasi Terbaru dari Tentor', `Skor ${latest.understanding_score ?? '—'}/5`);
    fill(meta, tanggal(latest.submitted_at), '·', latest.material_notes || 'Evaluasi');
    quote.textContent = latest.note_for_parent || 'Tanpa catatan.';
  } else evaluation.replaceChildren(note(doc, 'Belum ada evaluasi dari tentor.'));
}

export async function tagihan(doc, { api, toast }) {
  const waiting = doc.querySelector('#panel-menunggu');
  const history = doc.querySelector('#panel-riwayat');
  let data;
  try {
    data = await household(api);
  } catch (err) {
    waiting.replaceChildren(note(doc, `Tagihan belum bisa dimuat: ${err.message}`));
    history.replaceChildren();
    return;
  }
  const { family, unpaid, paid } = data;
  setText(doc.querySelector('header h1'), 'Tagihan · ' + family.name);
  const tabs = doc.querySelectorAll('[role="tab"]');
  tabs.forEach((tab) => tab.setAttribute('data-wired', ''));
  setText(tabs[0], `Menunggu (${unpaid.length})`);
  setText(tabs[1], `Riwayat lunas (${paid.length})`);

  const sample = waiting.querySelector('section[aria-label="Tagihan Menunggu Pembayaran"]').cloneNode(true);
  function invoiceCard(i, lunas) {
    const card = sample.cloneNode(true);
    if (lunas) card.setAttribute('aria-label', 'Tagihan lunas');
    fill(card, i.number, lunas ? 'Lunas' : `Jatuh tempo ${tanggal(i.due_date)}`,
      rupiah(lunas ? i.total : i.total - i.paid_total), lunas ? 'Pembayaran diterima' : TAGIHAN[i.status],
      lunas ? 'Sisa tagihan Rp 0' : 'Pembayaran transfer dikonfirmasi oleh admin.',
      lunas ? 'Buka Kuitansi PDF' : 'Bayar sekarang');
    const action = card.querySelector('button');
    const invoice = doc.createElement('button');
    invoice.type = 'button';
    invoice.textContent = 'Lihat Tagihan PDF';
    invoice.className = 'text-indigo-arkela font-label font-semibold';
    bind(invoice, () => bukaDokumen(api, toast, i.id));
    action.before(invoice);
    bind(action, () => lunas ? bukaDokumen(api, toast, i.id, true) : bayar(api, toast, i));
    return card;
  }
  waiting.replaceChildren(...unpaid.map((i) => invoiceCard(i, false)));
  if (!unpaid.length) waiting.replaceChildren(note(doc, 'Tidak ada tagihan yang menunggu pembayaran.'));

  history.replaceChildren(...paid.map((i) => invoiceCard(i, true)));
  if (!paid.length) history.replaceChildren(note(doc, 'Belum ada pembayaran lunas.'));
}

let dipilih; // sesi yang dibuka dari kalender
const MIN_AJUKAN = 2 * 3600000; // server menolak pengajuan kurang dari 2 jam sebelum sesi

const hari = (value) => new Date(value).toLocaleDateString('sv-SE'); // YYYY-MM-DD waktu setempat
const panjang = (date) => new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);

// Sesi milik keluarga, nama anak, dan kode kontraknya.
async function jadwalKeluarga(api) {
  const at = (days) => new Date(Date.now() + days * 86400000).toISOString();
  const [family, sessions] = await Promise.all([
    api('/api/v1/families/me'),
    api(`/api/v1/sessions?limit=100&from=${at(-45)}&to=${at(60)}`).then(listOf),
  ]);
  const ids = [...new Set(sessions.map((s) => s.contract_id))];
  const contracts = (await Promise.all(ids.map((id) => api(`/api/v1/contracts/${id}`).catch(() => null)))).filter(Boolean);
  const names = (s) => (family.students || []).filter((c) => s.student_ids?.includes(c.id)).map((c) => c.full_name).join(', ') || 'Sesi les';
  const code = (s) => contracts.find((c) => c.id === s.contract_id)?.code || '';
  return { family, sessions, contracts, names, code };
}

async function ajukan({ api, form, toast }, session) {
  if (Date.parse(session.starts_at) - Date.now() < MIN_AJUKAN) return toast('Pengajuan paling lambat 2 jam sebelum sesi dimulai.');
  form({
    title: 'Ajukan reschedule atau izin',
    submit: 'Kirim pengajuan',
    fields: [
      { name: 'type', label: 'Jenis', type: 'select', options: [['reschedule', 'Pindah jadwal'], ['leave', 'Izin tidak hadir']] },
      { name: 'proposed_date', label: 'Usulan tanggal', type: 'date', show: (v) => v.type === 'reschedule' },
      { name: 'proposed_time', label: 'Usulan jam', type: 'time', show: (v) => v.type === 'reschedule' },
      { name: 'reason', label: 'Alasan', type: 'textarea', required: true },
    ],
    onSubmit: async (v) => {
      const body = { session_id: session.id, type: v.type, reason: v.reason };
      if (v.type === 'reschedule' && v.proposed_date && v.proposed_time) body.proposed_starts_at = new Date(`${v.proposed_date}T${v.proposed_time}`).toISOString();
      await api('/api/v1/reschedule-requests', { method: 'POST', body });
      toast('Pengajuan terkirim ke admin.');
    },
  });
}

// Deret tujuh hari (minggu berjalan) dan daftar sesi pada hari yang dipilih.
export function kalender(doc, { sessions, list, heading, label, open }) {
  const strip = doc.querySelector('section[aria-label="Pilih Tanggal"]');
  const link = list.querySelector('a, button').cloneNode(true);
  const days = [...strip.querySelectorAll('button')];
  const [onClass, offClass] = [days[0].className, days[1].className];
  const monday = new Date();
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const show = (date, button) => {
    days.forEach((b) => { b.className = b === button ? onClass : offClass; });
    setText(heading, panjang(date));
    const today = sessions.filter((x) => hari(x.starts_at) === hari(date)).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    list.replaceChildren(...today.map((x) => {
      const card = link.cloneNode(true);
      fill(card, jam(x.starts_at), jam(x.ends_at), label(x), MODE[x.mode] || x.mode, '·', SESI[x.status]?.[0] || x.status, '›');
      bind(card, () => open(x));
      return card;
    }));
    if (!today.length) list.append(note(doc, 'Tidak ada sesi pada tanggal ini.'));
  };
  days.forEach((button, i) => {
    const date = new Date(monday.getTime() + i * 86400000);
    const [name, number, dot] = button.querySelectorAll('span');
    setText(name, HARI[date.getDay()]);
    setText(number, String(date.getDate()));
    if (dot) dot.style.visibility = sessions.some((x) => hari(x.starts_at) === hari(date)) ? 'visible' : 'hidden';
    bind(button, () => show(date, button));
  });
  const todayIndex = (new Date().getDay() + 6) % 7;
  show(new Date(monday.getTime() + todayIndex * 86400000), days[todayIndex]);
}

export async function jadwal(doc, context) {
  const { api, navigate, toast } = context;
  const { sessions, contracts, names, code } = await jadwalKeluarga(api);
  setText(doc.querySelector('#child-label'), 'Semua anak');

  kalender(doc, {
    sessions,
    list: doc.querySelector('section[aria-label="Daftar Agenda Sesi"]'),
    heading: doc.querySelector('#day-heading'),
    label: (x) => `${names(x)} · ${code(x)}`,
    open: (x) => { dipilih = x.id; navigate('/keluarga/sesi'); },
  });

  const paket = doc.querySelector('#panel-kontrak');
  setText(paket.querySelector('h2'), `Kontrak (${contracts.length})`);
  const holder = paket.querySelector('section');
  const row = holder.firstElementChild.cloneNode(true);
  holder.replaceChildren(...contracts.map((c) => {
    const card = row.cloneNode(true);
    const own = sessions.find((s) => s.contract_id === c.id);
    fill(card, own ? names(own) : 'Kontrak les', `${MODE[c.mode] || c.mode} · ${c.session_duration_min} menit`, c.code, String(c.quota_total), 'sesi per paket');
    return card;
  }));
  if (!contracts.length) holder.append(note(doc, 'Belum ada kontrak dengan jadwal.'));

  const riwayat = doc.querySelector('#panel-reschedule');
  const mine = await daftarPengajuan(api);
  riwayat.querySelector('section').replaceChildren(...(mine.length ? mine.map((r) => note(doc, `${uraian(r)} — ${STATUS[r.status]}. Alasan: ${r.reason}`)) : [note(doc, 'Belum ada pengajuan.')]));
  bind(byText(riwayat, 'button', 'Ajukan baru'), () => {
    const next = sessions.filter((s) => s.status === 'scheduled' && Date.parse(s.starts_at) - Date.now() >= MIN_AJUKAN)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
    if (!next) return toast('Tidak ada sesi terjadwal yang bisa diajukan.');
    ajukan(context, next);
  });
}

export async function sesi(doc, context) {
  const { api } = context;
  const { sessions, names, code } = await jadwalKeluarga(api);
  const session = sessions.find((s) => s.id === dipilih)
    || sessions.filter((s) => ['scheduled', 'ongoing'].includes(s.status) && Date.parse(s.ends_at) >= Date.now()).sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0]
    || sessions.at(-1);
  const main = doc.querySelector('main');
  const footer = doc.querySelector('footer');
  if (!session) {
    main.replaceChildren(note(doc, 'Belum ada sesi.'));
    if (footer) footer.style.display = 'none';
    return;
  }
  const summary = main.querySelector('section[aria-label="Ringkasan Sesi"]');
  fill(summary, SESI[session.status]?.[0] || session.status, '·', MODE[session.mode] || session.mode, names(session), `${tanggal(session.starts_at)} · ${jam(session.starts_at)}–${jam(session.ends_at)}`);
  const detail = main.querySelector('section[aria-label="Rincian Sesi"]');
  const [location, tutor, duration] = detail.children;
  location.querySelector('span').textContent = 'Kontrak';
  location.querySelector('span:last-child').textContent = code(session) || '—';
  tutor.style.display = 'none'; // nama tentor tidak disediakan server untuk akun orang tua
  duration.querySelector('span:last-child').textContent = `${Math.round((Date.parse(session.ends_at) - Date.parse(session.starts_at)) / 60000)} menit`;

  const done = ['done', 'reported'].includes(session.status);
  const steps = main.querySelector('section[aria-label="Status Pelaksanaan Sesi"]').querySelectorAll('p');
  setText(steps[0], `Jadwal: ${SESI[session.status]?.[0] || session.status}`);
  setText(steps[1], done || session.status === 'ongoing' ? 'Tentor sudah check-in' : 'Check-in GPS tentor (menunggu)');
  setText(steps[2], session.status === 'reported' ? 'Evaluasi sudah dikirim' : 'Evaluasi setelah sesi');
  const review = main.querySelector('section[aria-label="Ulasan untuk Tentor"]');
  if (review) review.style.display = 'none';

  const confirm = byText(doc, 'button', 'Konfirmasi jadwal');
  if (confirm) confirm.style.display = 'none';
  const request = byText(doc, 'button', 'Ajukan reschedule');
  if (session.status === 'scheduled') bind(request, () => ajukan(context, session));
  else if (request) request.style.display = 'none';
}

export async function akun(doc, { api, navigate, toast, form }) {
  const family = await api('/api/v1/families/me');
  const profile = doc.querySelector('section[aria-label="Profil Orang Tua"]');
  fill(profile, family.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase(), family.name, family.primary_phone);

  const children = doc.querySelector('section[aria-label="Anak Terdaftar"]');
  const title = children.querySelector('h2');
  const rows = (family.students || []).map((c) => Object.assign(doc.createElement('p'), {
    textContent: `${c.full_name}${c.grade ? ` · ${c.grade}` : ''} — ${c.status === 'active' ? 'Aktif' : 'Nonaktif'}`,
    className: 'py-2',
  }));
  children.replaceChildren(title, ...(rows.length ? rows : [note(doc, 'Belum ada anak terdaftar.')]));
  // Server belum menyediakan pengaturan notifikasi dan kotak notifikasi untuk orang tua.
  doc.querySelector('section[aria-label="Notifikasi WhatsApp"]').style.display = 'none';
  const inbox = byText(doc, 'button', 'Notifikasi');
  if (inbox) inbox.style.display = 'none';
  bind(byText(doc, 'button', 'Tiket bantuan'), () => form({
    title: 'Tiket bantuan',
    submit: 'Kirim tiket',
    fields: [
      { name: 'category', label: 'Kategori', type: 'select', options: [['schedule', 'Jadwal'], ['tutor', 'Tentor'], ['billing', 'Tagihan'], ['academic', 'Akademik'], ['technical', 'Teknis'], ['other', 'Lainnya']] },
      { name: 'subject', label: 'Subjek', required: true },
      { name: 'body', label: 'Pesan', type: 'textarea' },
    ],
    onSubmit: async (v) => {
      const ticket = await api('/api/v1/tickets', { method: 'POST', body: { category: v.category, subject: v.subject } });
      if (v.body) await api(`/api/v1/tickets/${ticket.id}/messages`, { method: 'POST', body: { body: v.body } });
      toast('Tiket terkirim.');
    },
  }));
  bind(byText(doc, 'a', 'Keluar dari akun'), async () => { await logout(); navigate('/keluarga/masuk'); });
}

// Kartu sesi berikutnya di Beranda.
async function sesiBerikutnya(doc, context) {
  const { api, navigate } = context;
  const { sessions, names, code } = await jadwalKeluarga(api);
  const next = sessions.filter((s) => ['scheduled', 'ongoing'].includes(s.status) && Date.parse(s.ends_at) >= Date.now())
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
  const card = doc.querySelector('section[aria-label="Sesi Berikutnya"]');
  if (!next) return card.replaceChildren(note(doc, 'Belum ada sesi mendatang.'));
  const [head, body, state] = card.children;
  fill(head, MODE[next.mode] || next.mode, 'Sesi Berikutnya', `Mulai ${jam(next.starts_at)} WIB`);
  setText(body.querySelector('h2'), `${names(next)} · ${tanggal(next.starts_at)}`);
  setText(body.querySelector('p'), `Kontrak ${code(next) || '—'}`);
  fill(state, SESI[next.status]?.[0] || next.status);
  bind(card.querySelector('a'), () => { dipilih = next.id; navigate('/keluarga/sesi'); });
  bind(card.querySelector('button'), () => ajukan(context, next));
  return undefined;
}
