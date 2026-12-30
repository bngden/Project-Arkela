// Layar yang bisa membaca data server: rute -> sumber data dan kolomnya.
const days = (n) => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(n));
const time = (n) => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(n));
const MODE = { home_visit: 'Home Visit', branch: 'Tatap Muka', online: 'Online' };

const rupiah = (n) => (n === null || n === undefined ? '' : `\`Rp${Number(n).toLocaleString('id-ID')}`);
const hhmm = (v) => time(v);

const OFFICE = ['owner', 'admin'];

export const LIVE = {
  '/kontrak': { title: 'Kontrak Kelas', roles: OFFICE, path: '/api/v1/contracts?limit=100', empty: 'Belum ada kontrak.',
    cols: ['Kode Kontrak', 'Mode', 'Jadwal', 'Mulai', 'Status'],
    row: (c) => [`\`${c.code}`, MODE[c.mode] || c.mode, c.schedule_type, c.start_date && days(c.start_date), `#${c.status}`] },
  '/bursa': { title: 'Bursa Order', roles: OFFICE, path: '/api/v1/job-orders?limit=100', empty: 'Belum ada tiket bursa.',
    cols: ['Kode', 'Mapel', 'Kecamatan', 'Mode', 'Status'],
    row: (o) => [`\`${o.code}`, `${o.subjects_text}\n${o.level_text}`, o.district, MODE[o.mode] || o.mode, `#${o.status}`] },
  '/jadwal': { title: 'Jadwal & Sesi', roles: OFFICE, path: '/api/v1/sessions?limit=100', empty: 'Belum ada sesi.',
    cols: ['Waktu', 'Mode', 'Siswa', 'Status'],
    row: (s) => [time(s.starts_at), MODE[s.mode] || s.mode, `${s.student_ids?.length || 0} siswa`, `#${s.status}`] },
  '/presensi': { title: 'Monitor Presensi', roles: OFFICE, path: '/api/v1/attendances/monitor', empty: 'Belum ada presensi hari ini.',
    cols: ['Sesi', 'Waktu', 'Mode', 'Status'],
    row: (s) => [`\`${String(s.session_id || s.id).slice(-8)}`, s.starts_at && time(s.starts_at), MODE[s.mode] || s.mode, `#${s.status || s.session_status}`] },
  '/admin/tentor': { title: 'Manajemen Tentor', roles: OFFICE, path: '/api/v1/tutors?limit=100', empty: 'Belum ada tentor.', cols: ['Nama', 'Gender', 'WhatsApp', 'Rating', 'Status'], row: (x) => [`${x.full_name}\n${x.email || ''}`, x.gender, x.phone, x.rating, `#${x.status}`] },
  '/admin/keluarga': { title: 'Keluarga & Siswa', roles: OFFICE, path: '/api/v1/families?limit=100', empty: 'Belum ada keluarga.', cols: ['Keluarga', 'WhatsApp', 'Email', 'Sumber'], row: (f) => [f.name, f.primary_phone, f.email, f.lead_source] },
  '/admin/akademik': { title: 'Master Akademik', roles: OFFICE, path: '/api/v1/packages?limit=100', empty: 'Belum ada paket.', cols: ['Paket', 'Mode', 'Sesi', 'Harga/sesi', 'Honor tentor'], row: (p) => [`${p.name}\n${p.code}`, p.mode, p.quota_sessions, rupiah(p.price_per_session), rupiah(p.tutor_fee_per_session)] },
  '/admin/cabang': { title: 'Cabang & Ruangan', roles: OFFICE, path: '/api/v1/branches?limit=100', empty: 'Belum ada cabang.', cols: ['Kode', 'Nama', 'Alamat', 'Status'], row: (b) => [`\`${b.code}`, b.name, b.address, b.is_active ? '#Aktif' : '#Nonaktif'] },
  '/admin/tagihan': { title: 'Kuota & Tagihan', roles: OFFICE, path: '/api/v1/invoices?limit=100', empty: 'Belum ada invoice.', cols: ['No. Invoice', 'Jatuh Tempo', 'Total', 'Terbayar', 'Status'], row: (i) => [`\`${i.number || '(draf)'}`, i.due_date?.slice(0, 10), rupiah(i.total), rupiah(i.paid_total), `#${i.status}`] },
  '/admin/payroll': { title: 'Payroll Tentor', roles: OFFICE, path: '/api/v1/payroll-periods', empty: 'Belum ada periode payroll.', cols: ['Mulai', 'Selesai', 'Status'], row: (p) => [p.period_start?.slice(0, 10), p.period_end?.slice(0, 10), `#${p.status}`] },
  '/admin/komunikasi': { title: 'Komunikasi & Laporan', roles: OFFICE, path: '/api/v1/tickets', empty: 'Belum ada tiket.', cols: ['Subjek', 'Kategori', 'Pelapor', 'Status'], row: (x) => [x.subject, x.category, x.reporter_role, `#${x.status}`] },
  '/konsol/tenant': { title: 'Manajemen Tenant & Onboarding', roles: ['super_admin'], path: '/platform/api/v1/tenants', empty: 'Belum ada tenant.', cols: ['Lembaga', 'Subdomain', 'Owner', 'Kota', 'Status'], row: (x) => [x.name, `\`${x.slug}.arkela.id`, x.owner_email, x.city, `#${x.status}`] },
  '/tentor/jadwal': { title: 'Jadwal & KBM', roles: ['tutor'], path: '/api/v1/tutor/sessions', empty: 'Tidak ada sesi hari ini.', item: (s) => [hhmm(s.starts_at), s.mode, `#${s.status}`] },
  '/tentor/bursa': { title: 'Bursa Kelas', roles: ['tutor'], path: '/api/v1/tutor/job-orders', empty: 'Belum ada lowongan yang cocok.', item: (o) => [`${o.subjects_text} · ${o.level_text}`, `${o.code} · ${o.district || o.mode}`, `#${o.status}`] },
  '/tentor/pendapatan': { title: 'Pendapatan', roles: ['tutor'], path: '/api/v1/tutor/earnings', empty: 'Belum ada pendapatan.', item: (e) => [e.description || e.type || 'Honor sesi', e.created_at?.slice(0, 10), String(e.amount ?? e.total ?? '')] },
  '/tentor/notifikasi': { title: 'Notifikasi', roles: ['tutor'], path: '/api/v1/notifications', empty: 'Belum ada notifikasi.', item: (n) => [n.title, n.body, n.read_at ? 'Dibaca' : '#Baru'] },
  '/tentor/bantuan': { title: 'Tiket Bantuan', roles: ['tutor'], path: '/api/v1/tickets', empty: 'Belum ada tiket.', item: (x) => [x.subject, x.category, `#${x.status}`] },
  '/keluarga/jadwal': { title: 'Jadwal', roles: ['parent'], path: '/api/v1/families/me/reports', empty: 'Belum ada sesi.', item: (r) => [r.subject_name || 'Sesi', r.starts_at && hhmm(r.starts_at), r.status && `#${r.status}`] },
};
