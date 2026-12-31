import { bind, byText, fill, listOf, repeated, rupiah, setText, tanggal, waktu } from './dom.jsx';
import { jam, MODE, SESI } from './data.jsx';
import { logout } from '../lib/api.jsx';
import { ubahKetersediaan } from './ketersediaan.jsx';

const CATEGORY = [['schedule', 'Jadwal'], ['tutor', 'Tentor'], ['billing', 'Honor'], ['academic', 'Akademik'], ['technical', 'Teknis'], ['other', 'Lainnya']];
let current; // sesi yang dibuka dari daftar

// Gagal mengambil satu bagian tidak boleh mengosongkan seluruh layar.
const safe = (promise) => promise.then((data) => ({ data }), (error) => ({ error }));
const note = (doc, text) => Object.assign(doc.createElement('p'), { textContent: text, className: 'p-3 text-text-secondary' });
// Tanpa from/to server hanya mengirim sesi hari ini.
const sessionsOf = (api) => {
  const at = (days) => new Date(Date.now() + days * 86400000).toISOString();
  return safe(api(`/api/v1/tutor/sessions?limit=100&from=${at(-45)}&to=${at(60)}`).then(listOf));
};
const honor = (o) => o.tutor_fee_per_session ? `${rupiah(o.tutor_fee_per_session)}/sesi` : 'Lihat detail';
// Tanpa pilihan, sesi yang sedang berjalan atau menunggu evaluasi didahulukan.
const pickSession = (sessions) => sessions.find((x) => x.id === current?.id)
  || ['ongoing', 'done', 'scheduled'].map((status) => sessions.find((x) => x.status === status)).find(Boolean)
  || sessions[0];
const open = (navigate, session, path = '/tentor/sesi') => { current = session; navigate(path); };

// Buka titik lokasi sesi di Google Maps; sesi online tidak punya lokasi.
// Titik lokasi hanya ada di detail sesi; diambil lebih dulu agar tab peta tidak diblokir browser.
async function peta(api, button, session, toast) {
  if (!button) return;
  if (session.mode === 'online') {
    button.style.display = 'none';
    return;
  }
  const point = (await safe(api(`/api/v1/sessions/${session.id}`))).data?.reference_point;
  bind(button, () => (point
    ? window.open(`https://www.google.com/maps/search/?api=1&query=${point.lat},${point.lng}`, '_blank', 'noopener')
    : toast('Titik lokasi sesi ini belum tersedia.')));
}

export async function beranda(doc, { api, navigate, toast }) {
  const month = new Date().toISOString().slice(0, 7);
  const [sessions, orders, profile] = await Promise.all([sessionsOf(api), safe(api('/api/v1/tutor/job-orders').then(listOf)), safe(api('/api/v1/tutor/profile'))]);
  const all = sessions.data || [];
  const next = all.filter((s) => ['scheduled', 'ongoing'].includes(s.status) && Date.parse(s.ends_at) > Date.now())
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
  const hero = doc.querySelector('section[aria-label="Sesi Berikutnya"]');
  if (next) {
    fill(hero, MODE[next.mode] || next.mode, 'Sesi Berikutnya', `Mulai ${jam(next.starts_at)}`, `Sesi ${tanggal(next.starts_at)}`, next.address_text || 'Alamat ada di detail sesi', ' ', 'Check-In GPS & Swafoto', 'Buka Maps', 'Detail Sesi →');
    bind(byText(hero, 'button', 'Check-In'), () => open(navigate, next, '/tentor/check-in'));
    await peta(api, byText(hero, 'button', 'Buka Maps'), next, toast);
    bind(byText(hero, 'a, button, span', 'Detail Sesi'), () => open(navigate, next));
  } else hero.replaceChildren(note(doc, sessions.error ? `Jadwal belum bisa dimuat: ${sessions.error.message}` : 'Belum ada sesi berikutnya.'));

  const stats = doc.querySelector('section[aria-label="Ringkasan Kinerja"]');
  const stat = (title, value, extra) => {
    const p = [...stats.querySelectorAll('p')].find((el) => el.textContent.trim() === title);
    const target = p?.parentElement.querySelectorAll('p')[1];
    if (!target) {
      const label = byText(stats, 'p, span', title);
      let box = label?.parentElement;
      while (box && [...box.querySelectorAll('span')].filter((el) => !el.children.length).length < 2) box = box.parentElement;
      if (box) {
        const [first, second] = [...box.querySelectorAll('span')].filter((el) => !el.children.length && el.textContent.trim());
        setText(first, value);
        setText(second, extra);
      }
      return;
    }
    const unit = target.querySelector('span') || p.parentElement.querySelector(':scope > span, :scope div > span:not(.rounded-full)');
    target.textContent = `${value} `;
    if (unit) {
      unit.textContent = extra;
      target.append(unit);
    }
  };
  const greeting = byText(doc, 'h1, h2, p, span', 'Halo,');
  if (greeting && profile.data) setText(greeting, `Halo, ${profile.data.full_name}`);
  const badgeCount = doc.querySelector('header button span:not(.material-symbols-outlined)');
  if (badgeCount) badgeCount.hidden = true;
  const done = all.filter((s) => s.starts_at.startsWith(month) && ['done', 'reported'].includes(s.status)).length;
  stat('Sesi Bulan Ini', sessions.error ? '—' : String(done), 'selesai');
  stat('Estimasi Honor', '—', 'lihat Pendapatan');
  stat('Rating Rata-rata', profile.data?.rating ? String(profile.data.rating) : '—', '★');
  stat('Lowongan Cocok', String(orders.data?.length ?? '—'), 'tiket');
  const follow = doc.querySelector('section[aria-label="Perlu Tindak Lanjut"]');
  const pending = all.filter((s) => s.status === 'done');
  const rows = [...follow.querySelectorAll('button')];
  rows[1]?.remove(); // konfirmasi jadwal tentatif dilakukan Admin
  setText(byText(follow, 'span', 'tugas'), `${pending.length} tugas`);
  if (pending.length) {
    setText(byText(rows[0], 'p', 'Evaluasi Cepat'), `${pending.length} Evaluasi Cepat Belum Diisi`);
    bind(rows[0], () => open(navigate, pending[0], '/tentor/evaluasi'));
  } else rows[0]?.remove();
  const news = doc.querySelector('section[aria-label="Pengumuman Terbaru"]');
  if (news) news.style.display = 'none';
}

export async function jadwal(doc, { api, navigate, toast, form, reload }) {
  const [sessions, profile] = await Promise.all([sessionsOf(api), safe(api('/api/v1/tutor/profile'))]);
  const all = sessions.data || [];
  const strip = doc.querySelector('[aria-label="Pilih tanggal mingguan"]');
  const days = [...strip.querySelectorAll('button')];
  const active = days[0].className;
  const idle = days[1].className;
  const monday = new Date();
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const label = doc.querySelector('#selected-day-label');
  const panel = doc.querySelector('#panel-kalender');
  const sample = panel.querySelector('article').cloneNode(true);
  const host = doc.createElement('div');
  host.className = 'flex flex-col gap-3';
  panel.querySelector('article').before(host);
  panel.querySelectorAll(':scope article').forEach((a) => { if (!host.contains(a)) a.remove(); });

  const show = (index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    const key = date.toLocaleDateString('en-CA');
    const list = all.filter((s) => new Date(s.starts_at).toLocaleDateString('en-CA') === key);
    days.forEach((b, i) => { b.className = i === index ? active : idle; });
    setText(label, new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }).format(date));
    setText(label.parentElement.querySelector('span'), `${list.length} sesi`);
    host.replaceChildren(...list.map((s) => {
      const card = sample.cloneNode(true);
      fill(card, `${jam(s.starts_at)}–${jam(s.ends_at)}`, MODE[s.mode] || s.mode, 'Sesi les', s.address_text || ' ', ' ', (SESI[s.status] || [s.status])[0], 'Detail & Check-In →');
      // Alamat contoh berupa teks bebas di samping span, jadi barisnya ditulis ulang.
      card.querySelector('p').textContent = s.address_text || 'Alamat ada di detail sesi';
      bind(card.querySelector('button'), () => open(navigate, s));
      return card;
    }));
    if (!list.length) host.append(note(doc, sessions.error ? `Jadwal belum bisa dimuat: ${sessions.error.message}` : 'Tidak ada sesi pada tanggal ini.'));
  };
  const ics = byText(doc, 'button', 'Ekspor .ics');
  if (ics) bind(ics, () => toast('Ekspor kalender belum disambungkan.'));
  days.forEach((button, i) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + i);
    const number = button.querySelectorAll('span')[1];
    setText(number, date.getDate());
    bind(button, () => show(i));
  });
  show((new Date().getDay() + 6) % 7);

  doc.querySelector('#panel-kelas')?.replaceChildren(note(doc, 'Daftar kontrak aktif belum tersedia untuk tentor.'));
  const names = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const slots = profile.data?.availabilities || [];
  const change = Object.assign(doc.createElement('button'), { type: 'button', textContent: 'Ubah ketersediaan', className: 'w-full px-4 py-3 rounded-md bg-indigo-arkela text-on-indigo-arkela' });
  doc.querySelector('#panel-ketersediaan')?.replaceChildren(
    note(doc, slots.length ? slots.map((a) => `${names[a.weekday]} ${a.start_time.slice(0, 5)}–${a.end_time.slice(0, 5)}`).join(' · ') : 'Belum ada slot ketersediaan. Isi lewat tombol di bawah.'),
    ...(profile.data ? [change] : []),
  );
  if (profile.data) bind(change, () => ubahKetersediaan({ api, form, toast, reload }, profile.data));
  doc.querySelector('#panel-reschedule')?.replaceChildren(note(doc, 'Pengajuan reschedule dilakukan dari detail sesi.'));
}

export async function bursa(doc, { api, form, toast, reload }) {
  const orders = listOf(await api('/api/v1/tutor/job-orders'));
  const panel = doc.querySelector('#panel-cocok');
  const sample = panel.querySelector('article').cloneNode(true);
  panel.replaceChildren(...orders.map((o) => {
    const card = sample.cloneNode(true);
    // Baris lokasi dan jadwal berisi teks bebas di samping span, jadi seluruh barisnya ditulis ulang.
    const [place, time] = card.querySelectorAll('p > span:not([aria-hidden])');
    place.textContent = o.district || 'Lokasi belum diisi';
    time.textContent = o.schedule_text || 'Jadwal menyusul';
    const [code, mode, , status] = card.querySelectorAll('span:not([aria-hidden])');
    setText(code, o.code);
    setText(mode, MODE[o.mode] || o.mode || 'Les');
    fill(status.parentElement, o.applied ? 'Sudah Dilamar' : 'Tersedia');
    setText(card.querySelector('h2'), [o.subjects_text, o.level_text].filter((t) => t && !/^[0-9a-f-]{36}/.test(t)).join(' · ') || o.code);
    const button = card.querySelector('button');
    fill(button.previousElementSibling, 'Estimasi Honor', honor(o));
    button.disabled = Boolean(o.applied);
    bind(button, () => form({
      title: `Ajukan mengajar ${o.code}`,
      submit: 'Ajukan',
      fields: [{ name: 'note', label: 'Catatan untuk Admin (opsional)', type: 'textarea' }],
      onSubmit: async (v) => {
        await api(`/api/v1/job-orders/${o.id}/applications`, { method: 'POST', body: v.note ? { note: v.note } : {} });
        toast('Lamaran terkirim.');
        reload();
      },
    }));
    return card;
  }));
  if (!orders.length) panel.replaceChildren(note(doc, 'Belum ada lowongan yang cocok dengan kompetensi dan jadwal Anda.'));
  const tabs = [...doc.querySelectorAll('[role="tab"]')];
  setText(tabs[0], `Lowongan Cocok (${orders.length})`);
  setText(tabs[1], 'Lamaran Saya');
  doc.querySelector('#panel-lamaran')?.replaceChildren(note(doc, 'Riwayat lamaran belum tersedia terpisah.'));
}

export async function pendapatan(doc, { api, toast }) {
  const profile = await api('/api/v1/tutor/profile');
  const [earnings, slips] = await Promise.all([api(`/api/v1/tutor/earnings?tutor_id=${profile.id}`), api(`/api/v1/tutor/payslips?tutor_id=${profile.id}`).then(listOf)]);
  const summary = doc.querySelector('section[aria-label="Ringkasan Estimasi Honor"]');
  fill(summary, 'Estimasi Honor Belum Direkap', `${earnings.total_sessions} sesi`, rupiah(earnings.total_amount), 'Bonus/potongan tampil setelah periode disetujui.');
  ['Rincian Status Honor', 'Rincian Sesi Terbaru'].forEach((name) => { const s = doc.querySelector(`section[aria-label="${name}"]`); if (s) s.style.display = 'none'; });
  let slipCard = byText(doc, 'h2, h3, span, p', 'Slip Gaji Terakhir');
  while (slipCard && !slipCard.querySelector('button')) slipCard = slipCard.parentElement;
  if (slipCard) slipCard.style.display = 'none';
  const monthPicker = byText(doc.querySelector('header'), 'button', '202');
  if (monthPicker) monthPicker.style.display = 'none';
  const history = doc.querySelector('[id^="panel-riwayat"]');
  if (history) {
    history.replaceChildren(...slips.map((s) => {
      const item = note(doc, `${tanggal(s.period_start)} – ${tanggal(s.period_end)} · ${s.total_sessions} sesi · ${rupiah(s.total_amount)} · ${s.status}`);
      const download = Object.assign(doc.createElement('button'), { type: 'button', textContent: 'Unduh Slip PDF', className: 'block mt-1 text-indigo-arkela underline' });
      item.append(download);
      bind(download, async () => {
        // Jendela dibuka saat klik agar tidak diblokir peramban.
        const tab = window.open('', '_blank');
        try {
          const { url } = await api(`/api/v1/tutor/payslips/${s.id}?tutor_id=${profile.id}`);
          if (tab) tab.location = url;
        } catch (err) {
          tab?.close();
          toast(err.message);
        }
      });
      return item;
    }));
    if (!slips.length) history.replaceChildren(note(doc, 'Belum ada slip gaji.'));
  }
}

export async function akun(doc, { api, navigate }) {
  const p = await api('/api/v1/tutor/profile');
  const head = doc.querySelector('section[aria-label="Identitas Tentor"]');
  fill(head, p.full_name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase(), p.full_name, p.status, 'Tentor', p.email || ' ', p.phone);
  const bio = doc.querySelector('section[aria-label="Biodata dan Kompetensi"]');
  setText(byText(bio, 'span', 'Kec.'), (p.service_districts || []).join(', ') || 'Belum diisi');
  [...bio.querySelectorAll('span')].filter((s) => / (SMP|SMA)$/.test(s.textContent.trim())).forEach((s, i) => { if (i || p.competencies.length) s.remove(); else s.textContent = 'Belum ada'; });
  const docs = doc.querySelector('section[aria-label="Dokumen Verifikasi"]');
  if (docs && !p.documents?.length) docs.replaceChildren(docs.querySelector('h2'), note(doc, 'Belum ada dokumen.'));
  const count = byText(doc.querySelector('section[aria-label="Menu Tambahan"]'), 'span', '2');
  if (count) count.hidden = true;
  const bank = doc.querySelector('section[aria-label="Rekening Penerima Honor"]');
  fill(bank, 'Rekening Penerima Honor', `${p.bank_name || 'Bank belum diisi'} · ${p.bank_account_masked || '—'}`, `a.n. ${p.full_name}`, 'Perubahan rekening dilakukan lewat Admin.');
  bind(byText(doc, 'button', 'Keluar'), async () => { await logout(); navigate('/tentor/masuk', { replace: true }); });
}

export async function sesi(doc, { api, navigate, form, toast }) {
  const result = await sessionsOf(api);
  const sessions = result.data || [];
  const s = pickSession(sessions);
  const head = doc.querySelector('section[aria-label="Ringkasan Sesi"]');
  setText(byText(doc.querySelector('header'), 'span, p', 'JKS-'), s ? 'Sesi les' : ' ');
  if (!s) return doc.querySelector('main').replaceChildren(note(doc, result.error ? `Sesi belum bisa dimuat: ${result.error.message}` : 'Belum ada sesi.'));
  current = s;
  fill(head, MODE[s.mode] || s.mode, (SESI[s.status] || [s.status])[0], 'Sesi les', `${tanggal(s.starts_at)} · ${jam(s.starts_at)}–${jam(s.ends_at)}`, s.address_text || 'Alamat belum tersedia', 'Buka Maps');
  ['Profil Pedagogis Siswa', '3 Evaluasi Sesi Terakhir'].forEach((name) => { const section = doc.querySelector(`section[aria-label="${name}"]`); if (section) section.style.display = 'none'; });
  await peta(api, byText(head, 'button', 'Buka Maps'), s, toast);
  const move = byText(doc, 'button', 'Ajukan Reschedule');
  if (move) {
    move.disabled = s.status !== 'scheduled';
    bind(move, () => form({
      title: 'Ajukan reschedule / izin',
      note: 'Menunggu persetujuan Admin.',
      submit: 'Kirim Pengajuan',
      fields: [
        { name: 'type', label: 'Jenis', type: 'select', options: [['reschedule', 'Pindah jadwal'], ['leave', 'Izin'], ['substitute', 'Minta pengganti']] },
        { name: 'date', label: 'Tanggal usulan', type: 'date', required: true, show: (v) => v.type === 'reschedule' },
        { name: 'time', label: 'Jam usulan', type: 'time', required: true, show: (v) => v.type === 'reschedule' },
        { name: 'reason', label: 'Alasan', type: 'textarea', required: true },
      ],
      onSubmit: async (v) => {
        await api('/api/v1/reschedule-requests', { method: 'POST', body: { session_id: s.id, type: v.type, reason: v.reason, ...(v.type === 'reschedule' && { proposed_starts_at: new Date(`${v.date}T${v.time}`).toISOString() }) } });
        toast('Pengajuan terkirim.');
      },
    }));
  }
  const checkIn = byText(doc, 'button', 'Check-In');
  if (checkIn) {
    bind(checkIn, () => navigate(s.status === 'done' ? '/tentor/evaluasi' : '/tentor/check-in'));
    if (['ongoing', 'done'].includes(s.status)) fill(checkIn, s.status === 'ongoing' ? 'Check-Out' : 'Isi Evaluasi');
    checkIn.disabled = !['scheduled', 'ongoing', 'done'].includes(s.status);
  }
  return undefined;
}

export async function notifikasi(doc, { api, reload, toast }) {
  const items = listOf(await api('/api/v1/notifications?limit=100'));
  const today = doc.querySelector('section[aria-label="Notifikasi Hari Ini"]');
  const sample = today.querySelector('article').cloneNode(true);
  sample.removeAttribute('onclick');
  today.querySelectorAll('article').forEach((a) => a.remove());
  const older = doc.querySelector('section[aria-label="Notifikasi Kemarin"]');
  if (older) older.style.display = 'none';
  setText(today.querySelector('h2'), 'Terbaru');
  const unread = items.filter((n) => !n.read_at).length;
  setText(byText(doc, 'span', 'Belum Dibaca'), `${unread} Belum Dibaca`);
  setText(byText(doc, '[role="tab"]', 'Belum Dibaca'), `Belum Dibaca (${unread})`);
  const readAll = byText(doc, 'button', 'Tandai Semua');
  if (readAll) readAll.hidden = !unread;
  if (readAll) bind(readAll, async () => {
    try {
      await Promise.all(items.filter((n) => !n.read_at).map((n) => api(`/api/v1/notifications/${n.id}/read`, { method: 'POST', body: {} })));
      reload();
    } catch (err) {
      toast(err.message);
    }
  });
  today.append(...items.map((n) => {
    const card = sample.cloneNode(true);
    fill(card, n.category || n.type || 'Info', waktu(n.created_at), n.title || 'Notifikasi', n.body || n.message || ' ');
    card.setAttribute('data-wired', '');
    card.style.opacity = n.read_at ? '0.6' : '1';
    card.onclick = async () => {
      if (n.read_at) return;
      try { await api(`/api/v1/notifications/${n.id}/read`, { method: 'POST', body: {} }); reload(); } catch (err) { toast(err.message); }
    };
    return card;
  }));
  if (!items.length) today.append(note(doc, 'Belum ada notifikasi.'));
}

export async function bantuan(doc, { api, toast, reload }) {
  const tickets = listOf(await api('/api/v1/tickets?limit=50'));
  const active = doc.querySelector('[aria-label^="Tiket Aktif"]');
  const closed = doc.querySelector('[aria-label^="Tiket Selesai"]');
  const list = tickets.map((t) => note(doc, `${CATEGORY.find(([v]) => v === t.category)?.[1] || t.category} · ${t.subject} · ${t.status}`));
  active.replaceChildren(...(list.length ? list : [note(doc, 'Belum ada tiket.')]));
  if (closed) closed.style.display = 'none';
  const box = doc.querySelector('[aria-label="Kategori Tiket"]');
  const chips = [...box.querySelectorAll('button')];
  const on = chips[0].className;
  const off = chips[1].className;
  const values = ['schedule', 'other', 'billing', 'other', 'technical'];
  let category = values[0];
  chips.forEach((chip, i) => bind(chip, () => {
    category = values[i];
    chips.forEach((c) => { c.className = c === chip ? on : off; });
  }));
  const subject = doc.querySelector('#ticket-subject');
  const desc = doc.querySelector('#ticket-desc');
  [subject, desc].forEach((el) => el.setAttribute('data-wired', ''));
  bind(byText(doc, 'a, button', '+ Buat Tiket'), () => subject.focus());
  bind(byText(doc, 'button', 'Kirim Tiket'), async () => {
    if (subject.value.trim().length < 3) return toast('Isi subjek minimal 3 huruf.');
    try {
      const ticket = await api('/api/v1/tickets', { method: 'POST', body: { category, subject: subject.value.trim() } });
      if (desc.value.trim()) await api(`/api/v1/tickets/${ticket.id}/messages`, { method: 'POST', body: { body: desc.value.trim() } });
      toast('Tiket terkirim.');
      reload();
    } catch (err) {
      toast(err.message);
    }
    return undefined;
  });
}

const position = () => new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(
  (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy_m: Math.max(p.coords.accuracy, 1) }),
  () => reject(new Error('Lokasi tidak bisa dibaca. Izinkan akses lokasi.')),
  { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
));
const location = async () => {
  const samples = [await position(), await position(), await position()];
  return { ...samples[2], samples, device_time: new Date().toISOString() };
};

export async function checkin(doc, { api, navigate, toast }) {
  // Status sesi dibaca ulang: setelah check-in, layar yang sama dipakai untuk check-out.
  current = pickSession((await sessionsOf(api)).data || []);
  const leaving = current?.status === 'ongoing';
  const gps = doc.querySelector('section[aria-label="Verifikasi Lokasi GPS"]');
  const photo = doc.querySelector('section[aria-label="Swafoto Kehadiran"]');
  const reason = doc.querySelector('#checkin-note');
  reason.setAttribute('data-wired', '');
  const submit = doc.querySelector('#checkin-note').closest('main').nextElementSibling.querySelector('button');
  const input = Object.assign(doc.createElement('input'), { type: 'file', accept: 'image/*', capture: 'user' });
  input.setAttribute('data-wired', '');
  const picker = note(doc, 'Pilih swafoto:');
  picker.append(input);
  photo.replaceChildren(leaving ? note(doc, 'Check-out tidak memerlukan swafoto. Isi catatan bila sesi lebih singkat dari setengah durasi.') : picker);
  if (leaving) {
    fill(submit, 'Konfirmasi Check-Out');
    setText(byText(doc.querySelector('header'), 'h1, h2, span', 'Check-In'), 'Check-Out Sesi');
  }
  const status = note(doc, current ? `Sesi ${tanggal(current.starts_at)} ${jam(current.starts_at)}. Lokasi dibaca saat dikirim.` : 'Buka sesi dari Beranda atau Jadwal terlebih dahulu.');
  gps.replaceChildren(status);
  bind(submit, async () => {
    const file = input.files[0];
    if (!current || (!leaving && !file)) return toast(current ? 'Ambil swafoto terlebih dahulu.' : 'Pilih sesi terlebih dahulu.');
    try {
      const here = await location();
      const extra = reason.value.trim().length >= 3 && { reason: reason.value.trim() };
      if (leaving) {
        await api(`/api/v1/sessions/${current.id}/check-out`, { method: 'POST', idempotent: true, body: { ...here, ...extra } });
        toast('Check-out berhasil. Lanjutkan dengan evaluasi.');
        return navigate('/tentor/evaluasi');
      }
      const data = await new Promise((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result.split(',')[1]); r.readAsDataURL(file); });
      await api(`/api/v1/sessions/${current.id}/check-in`, { method: 'POST', idempotent: true, body: { ...here, ...extra, selfie_base64: data, selfie_mime_type: file.type } });
      toast('Check-in berhasil.');
      navigate('/tentor/sesi');
    } catch (err) {
      toast(err.message);
    }
    return undefined;
  });
}

export async function evaluasi(doc, { api, navigate, toast }) {
  if (!current) current = (await sessionsOf(api)).data?.find((x) => x.status === 'done');
  const topics = listOf(await api('/api/v1/topics?limit=100'));
  const select = doc.querySelector('#bab-select');
  const score = doc.querySelector('#exercise-score');
  const parent = doc.querySelector('#parent-note');
  [select, score, parent].forEach((el) => el.setAttribute('data-wired', ''));
  let title = byText(doc, 'span', 'Fajar Pratama');
  setText(title, current ? 'Sesi les' : 'Pilih sesi dari Jadwal');
  title = byText(doc, 'span', '16:00');
  setText(title, current ? `${tanggal(current.starts_at)} · ${jam(current.starts_at)}–${jam(current.ends_at)}` : ' ');
  select.replaceChildren(...[{ id: '', name: 'Pilih bab (opsional)' }, ...topics].map((t) => Object.assign(doc.createElement('option'), { value: t.id, textContent: t.name })));
  score.value = '';
  parent.value = '';
  setText(doc.querySelector('#note-counter'), '0 / 300');
  const pick = (label) => {
    const buttons = [...doc.querySelector(`[aria-label="${label}"]`).querySelectorAll('button')];
    const classes = buttons.map((b) => b.className);
    const on = classes.find((c, i) => classes.indexOf(c) === i && classes.filter((x) => x === c).length === 1) || classes[0];
    const off = classes.find((c) => c !== on) || classes[0];
    const state = { value: -1 };
    buttons.forEach((b, i) => bind(b, () => { state.value = i; buttons.forEach((x) => { x.className = x === b ? on : off; }); }));
    buttons.forEach((b) => { b.className = off; });
    return state;
  };
  const attendance = pick('Status Kehadiran Siswa');
  const understanding = pick('Skor Pemahaman');
  const photos = byText(doc, 'button', 'Tambah Foto')?.closest('section, div');
  // Unggah foto belum tersambung; seluruh blok beserta judulnya disembunyikan.
  if (photos) photos.parentElement.style.display = 'none';
  const submit = parent.closest('main').nextElementSibling.querySelector('button');
  bind(submit, async () => {
    if (!current?.student_ids?.length) return toast('Buka sesi dari Jadwal terlebih dahulu.');
    if (attendance.value < 0) return toast('Pilih status kehadiran.');
    const student = {
      attendance: ['present', 'sick', 'permitted', 'absent'][attendance.value],
      understanding_score: understanding.value < 0 ? null : understanding.value + 1,
      exercise_score: score.value === '' ? null : Number(score.value),
      note_for_parent: parent.value.trim() || null,
    };
    try {
      await api(`/api/v1/sessions/${current.id}/report`, { method: 'POST', idempotent: true, body: { topic_id: select.value || null, students: current.student_ids.map((student_id) => ({ student_id, ...student })) } });
      toast('Evaluasi terkirim.');
      navigate('/tentor');
    } catch (err) {
      toast(err.message);
    }
    return undefined;
  });
}
