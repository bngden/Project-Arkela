import { bind, byText, fill, listOf, rupiah, setText, tanggal } from './dom.jsx';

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

export async function beranda(doc, { api, navigate, toast }) {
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

  // Server belum menyediakan jadwal untuk orang tua.
  doc.querySelector('section[aria-label="Sesi Berikutnya"]').replaceChildren(note(doc, 'Jadwal sesi belum bisa ditampilkan untuk orang tua: server belum menyediakannya.'));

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
    fill(evaluation, 'Evaluasi Terbaru dari Tentor', `Skor ${latest.understanding_score ?? '—'}/5`, tanggal(latest.submitted_at), latest.material_notes || 'Evaluasi', ' ', latest.note_for_parent || 'Tanpa catatan.', 'Lihat Semua Perkembangan →');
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
  const { unpaid, paid } = data;
  const tabs = doc.querySelectorAll('[role="tab"]');
  setText(tabs[0], `Menunggu (${unpaid.length})`);
  setText(tabs[1], `Riwayat lunas (${paid.length})`);

  const sample = waiting.querySelector('section[aria-label="Tagihan Menunggu Pembayaran"]').cloneNode(true);
  waiting.replaceChildren(...unpaid.map((i) => {
    const card = sample.cloneNode(true);
    fill(card, i.number, `Jatuh tempo ${tanggal(i.due_date)}`, rupiah(i.total - i.paid_total), TAGIHAN[i.status], 'QRIS atau Virtual Account', 'Bayar sekarang');
    bind(card.querySelector('button'), () => bayar(api, toast, i));
    return card;
  }));
  if (!unpaid.length) waiting.replaceChildren(note(doc, 'Tidak ada tagihan yang menunggu pembayaran.'));

  history.replaceChildren(...paid.map((i) => note(doc, `${i.number} · ${rupiah(i.total)} · Lunas`)));
  if (!paid.length) history.replaceChildren(note(doc, 'Belum ada pembayaran lunas.'));
}
