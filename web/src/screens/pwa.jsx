// Aplikasi ponsel: Tentor, Keluarga, dan Siswa.
const week = [['Sen', 28], ['Sel', 29], ['Rab', 30], ['Kam', 31], ['Jum', 1], ['Sab', 2], ['Min', 3]].map(([d, n]) => [d, n]);
const card = (blocks, extra = {}) => ({ t: 'card', blocks, ...extra });
const hhmm = (v) => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(v));

export const NAV = {
  tentor: [['home', 'Beranda', ''], ['calendar_month', 'Jadwal', 'jadwal'], ['work_outline', 'Bursa', 'bursa'], ['account_balance_wallet', 'Pendapatan', 'pendapatan'], ['person', 'Akun', 'akun']],
  keluarga: [['home', 'Beranda', ''], ['calendar_month', 'Jadwal', 'jadwal'], ['trending_up', 'Perkembangan', 'perkembangan'], ['receipt_long', 'Tagihan', 'tagihan'], ['person', 'Akun', 'akun']],
  belajar: [['home', 'Beranda', ''], ['calendar_month', 'Jadwal', 'jadwal'], ['menu_book', 'Belajar', 'materi'], ['person', 'Akun', 'akun']],
};

export const tentor = [
  { path: '', head: ['Halo, Raka Wijaya', 'Bimbel Cendekia · Aktif'], bell: 'notifikasi', blocks: [
    card([{ t: 'kv', rows: [['Home Visit · Sesi berikutnya', '#Mulai 16:00']] }, { t: 'title', text: 'Matematika · Fajar Pratama (9 SMP)', sub: 'Jl. Kaliurang Km 5, Depok, Sleman · 42 m dari titik rumah' }, { t: 'buttons', items: ['*Check-In GPS & Swafoto', 'Detail Sesi'], links: ['/tentor/check-in', '/tentor/sesi'] }], { accent: true }),
    { t: 'stats', cols: 2, items: [['Sesi Bulan Ini', '18', 'selesai'], ['Estimasi Honor', 'Rp1.260.000'], ['Rating Rata-rata', '4,9 ★'], ['Lowongan Cocok', '4', 'tiket baru', 'warning']] },
    card([{ t: 'list', links: ['/tentor/evaluasi'], items: [['1 Evaluasi Cepat Belum Diisi', 'Wajib diisi', 'Isi Sekarang →'], ['1 Jadwal Tentatif Perlu Dikonfirmasi', null, 'Konfirmasi →']] }], { title: 'Perlu Tindak Lanjut', badge: '#2 tugas|warning' }) ] },
  { path: 'jadwal', head: ['Jadwal & KBM', 'Bimbel Cendekia Nusantara'], live: { path: '/api/v1/tutor/sessions', empty: 'Tidak ada sesi hari ini.', item: (s) => [hhmm(s.starts_at), s.mode, `#${s.status}`] }, blocks: [
    { t: 'tabs', items: [['Kalender', [{ t: 'dates', items: week }, { t: 'label', text: 'Senin, 28 Des 2026 · 3 sesi' },
      card([{ t: 'title', text: 'Matematika · Fajar Pratama (9 SMP)', sub: '16:00–17:30 · Jl. Kaliurang Km 5, Sleman · JKS-2612-0042' }, { t: 'kv', rows: [['Status', '#Terjadwal']] }, { t: 'buttons', items: ['*Detail & Check-In'], links: ['/tentor/sesi'] }]),
      card([{ t: 'title', text: 'Fisika · Citra Kirana (11 SMA)', sub: '19:00–20:30 · Online · JKS-2612-0058' }, { t: 'buttons', items: ['Buka Tautan'] }]),
      card([{ t: 'title', text: 'Kimia · Bima Saputra', sub: '14:00–15:30' }, { t: 'note', tone: 'danger', text: 'Kuota habis: sesi ditahan sampai orang tua melunasi tagihan.' }])]],
    ['Kelas Aktif', [{ t: 'list', boxed: true, items: [['Fajar Pratama · Matematika', 'Sen & Kam 16:00', '#Aktif'], ['Citra Kirana · Fisika', 'Rab 19:00', '#Aktif']] }]], ['Ketersediaan', [{ t: 'toggles', items: [['Senin 15:00–20:00', true], ['Selasa 15:00–20:00', true], ['Sabtu 08:00–14:00', true], ['Minggu', false]] }]], ['Reschedule', [{ t: 'list', boxed: true, items: [['Fisika dipindah ke Kam, 31 Des 16:00', 'Diajukan 25 Des', '#Disetujui|success']] }]]] }] },
  { path: 'bursa', head: ['Bursa Kelas', 'Lowongan sesuai mapel & wilayah Anda. Alamat lengkap dan kontak disembunyikan.'], live: { path: '/api/v1/tutor/job-orders', empty: 'Belum ada lowongan yang cocok.', item: (o) => [`${o.subjects_text} · ${o.level_text}`, `${o.code} · ${o.district || o.mode}`, `#${o.status}`] }, blocks: [
    { t: 'tabs', items: [['Lowongan Cocok (4)', [card([{ t: 'kv', rows: [['C-2051 · Home Visit', '#Bebas Bentrok|success']] }, { t: 'title', text: 'Matematika & Fisika · SMA Kelas 10', sub: 'Kec. Depok, Sleman · ±2,1 km · Minggu sore (tentatif) · 90 mnt' }, { t: 'kv', rows: [['Estimasi Honor', '`Rp50.000/sesi + transport']] }, { t: 'buttons', block: true, items: ['*Ajukan Mengajar'] }], { accent: true }),
      card([{ t: 'kv', rows: [['C-2044', '#Sudah Dilamar|success']] }, { t: 'title', text: 'Bahasa Inggris · SMP Kelas 8 · Kec. Mlati', sub: 'Sen & Rab · 18:30–20:00 · Di Cabang' }, { t: 'buttons', block: true, items: ['!Tarik Lamaran'] }]),
      card([{ t: 'kv', rows: [['C-2053', '#Bentrok Jadwal']] }, { t: 'title', text: 'Kimia · SMA Kelas 12 · Online', sub: 'Sabtu · 16:00–17:30 · Bentrok dengan jadwal rutin Anda' }])]], ['Lamaran Saya (1)', [{ t: 'list', boxed: true, items: [['C-2044 · Bahasa Inggris', 'Dilamar 26 Des', '#Menunggu']] }]]] }] },
  { path: 'pendapatan', head: ['Pendapatan', 'Desember 2026'], live: { path: '/api/v1/tutor/earnings', empty: 'Belum ada pendapatan.', item: (e) => [e.description || e.type || 'Honor sesi', e.created_at?.slice(0, 10), String(e.amount ?? e.total ?? '')] }, blocks: [
    { t: 'tabs', items: [['Estimasi Berjalan', [card([{ t: 'big', value: 'Rp1.260.000', sub: 'Estimasi honor bulan ini · 18 sesi. Bonus/potongan tampil setelah disetujui Owner.' }], { tone: 'dark' }), { t: 'stats', cols: 3, items: [['Terverifikasi', '16 sesi', 'Rp1.120.000', 'success'], ['Tertahan', '2 sesi', 'Rp140.000', 'warning'], ['Sengketa', '0 sesi', 'Rp0', 'danger']] },
      card([{ t: 'list', boxed: true, items: [['Alya P. · Matematika', '27 Des · Home Visit · 90 mnt\nRp50.000 + Rp15.000', '#Tertahan · Belum Lapor|warning'], ['Raka D. · Fisika SMA', '26 Des · Home Visit\nRp55.000 + Rp15.000', '#Terverifikasi'], ['Nadia S. · Matematika', '24 Des · Di Cabang\nRp50.000 + Rp0', '#Terverifikasi']] }], { title: 'Rincian Sesi Terbaru' })]],
    ['Riwayat & Slip Gaji', [card([{ t: 'kv', rows: [['Rekening tujuan', 'BCA •••• 4821'], ['Total diterima', '`Rp1.840.000']] }, { t: 'buttons', block: true, items: ['Unduh Slip PDF'] }], { title: 'Slip Gaji November 2026', badge: '#Transferred' })]]] }] },
  { path: 'akun', head: ['Akun & Profil'], blocks: [
    card([{ t: 'title', text: 'Raka Wijaya', sub: 'Tentor · Tier Reguler · +62812••••8821' }], { badge: '#Approved', title: ' ' }),
    card([{ t: 'kv', rows: [['Domisili', 'Kec. Depok, Sleman'], ['Mapel Tersertifikasi', 'Matematika SMP, Matematika SMA, Fisika SMA']] }], { title: 'Biodata & Kompetensi', badge: 'Read-only' }),
    card([{ t: 'kv', rows: [['KTP', '#Terverifikasi'], ['CV', '#Terverifikasi'], ['Ijazah / KTM', '#Terverifikasi']] }], { title: 'Dokumen Verifikasi' }),
    card([{ t: 'note', icon: 'account_balance', text: 'BCA •••• 4821 a.n. Raka Wijaya. Ubah rekening wajib verifikasi OTP ulang.' }], { title: 'Rekening Penerima Honor' }),
    { t: 'list', boxed: true, chevron: true, links: ['/tentor/notifikasi', '/tentor/bantuan'], items: [['Notifikasi', null, '2'], ['Tiket Bantuan']] }] },
  { path: 'sesi', back: true, head: ['Detail Sesi', 'JKS-2612-0042'], blocks: [
    card([{ t: 'title', text: 'Matematika · 90 Menit', sub: 'Senin, 28 Des 2026 · 16:00–17:30 WIB' }, { t: 'note', icon: 'location_on', text: 'Jl. Kaliurang Km 5 No. 12, Depok, Sleman' }, { t: 'buttons', items: ['Buka Maps'] }]),
    card([{ t: 'kv', rows: [['Siswa', 'Fajar Pratama · Kelas 9 SMP'], ['Preferensi Gender', 'Bebas'], ['Catatan Akademik', 'Perlu penguatan aljabar & pecahan']] }, { t: 'note', tone: 'danger', icon: 'lock', text: 'Alergi debu kapur (hanya untuk tentor bertugas)' }], { title: 'Profil Pedagogis Siswa' }),
    card([{ t: 'list', boxed: true, items: [['Bab 3: Pecahan', '21 Des · Sudah lancar penyebut sama.', 'Skor 4/5'], ['Bab 2: KPK & FPB', '14 Des · Perlu latihan soal cerita.', 'Skor 3/5'], ['Bab 1: Bilangan Bulat', '07 Des · Sangat baik.', 'Skor 5/5']] }], { title: '3 Evaluasi Sesi Terakhir' }),
    { t: 'buttons', items: ['*Check-In GPS & Swafoto'], links: ['/tentor/check-in'] }, { t: 'buttons', block: true, items: ['Ajukan Reschedule / Izin'] }] },
  { path: 'check-in', back: true, head: ['Check-In Sesi', 'Offline-ready'], blocks: [
    card([{ t: 'map', label: 'Rumah siswa · radius 100 m' }, { t: 'note', text: '-7.7956, 110.3695 · Akurasi ±12 m · 3 sampel valid' }], { title: '1. Verifikasi Lokasi GPS', badge: '#Dalam Radius (42 m)|success' }),
    card([{ t: 'photo', label: 'Pratinjau swafoto tentor' }, { t: 'buttons', block: true, items: ['Ambil Ulang Swafoto'] }], { title: '2. Swafoto Kehadiran' }),
    { t: 'form', fields: [['Catatan Kehadiran (opsional)', '']] }, { t: 'buttons', block: true, items: ['*Konfirmasi Check-In'] }, { t: 'text', muted: true, text: 'Setelah sesi berjalan ≥50% durasi, tombol berubah menjadi Check-Out.' }] },
  { path: 'evaluasi', back: true, head: ['Evaluasi 45 Detik', 'Edit maks. 2 jam'], blocks: [
    card([{ t: 'title', text: 'Matematika · Fajar Pratama (9 SMP)', sub: '16:00–17:30 WIB' }]),
    card([{ t: 'form', fields: [['Bab / Topik', 'Bab 3: Pecahan & Operasi Aljabar', 'select']] }, { t: 'grid', cols: 2, items: [{ t: 'photo', label: 'Latihan_01' }, { t: 'photo', label: '+ Tambah Foto' }] }], { title: 'Materi yang Dibahas' }),
    card([{ t: 'pick', items: ['Hadir', 'Sakit', 'Izin', 'Alpa'] }, { t: 'pick', label: 'Skor Pemahaman (1–5)', items: ['1', '2', '3', '4', '5'], active: 3 }, { t: 'form', fields: [['Nilai Latihan (0–100)', '85']] }], { title: 'Kehadiran & Pemahaman Siswa' }),
    card([{ t: 'form', fields: [['Catatan', 'Fajar sudah lancar menjumlahkan pecahan beda penyebut.', 'area']] }], { title: 'Catatan untuk Orang Tua' }),
    { t: 'buttons', block: true, items: ['*Kirim Laporan Evaluasi'] }] },
  { path: 'notifikasi', back: true, head: ['Notifikasi', '2 belum dibaca'], live: { path: '/api/v1/notifications', empty: 'Belum ada notifikasi.', item: (n) => [n.title, n.body, n.read_at ? 'Dibaca' : '#Baru'] }, blocks: [
    { t: 'chips', items: ['Semua', 'Belum Dibaca (2)', 'Jadwal & Sesi', 'Bursa & Payroll'] }, { t: 'label', text: 'Hari ini' },
    { t: 'list', items: [['Evaluasi sesi belum lengkap', 'Sesi Matematika · Fajar Pratama menunggu laporan.', '10 mnt', null, 'rate_review', 'warning'], ['Lowongan baru cocok: C-2051', 'Matematika SMA · Kec. Depok (±2,1 km).', '1 jam', null, 'work_outline', 'info']] }, { t: 'label', text: 'Kemarin' },
    { t: 'list', items: [['Pengajuan pindah jadwal disetujui', 'Sesi Fisika dipindah ke Kamis, 31 Des 16:00.', null, null, 'event_repeat', 'success'], ['Slip gaji November 2026 tersedia', 'Transferred ke BCA •••• 4821.', null, null, 'payments', 'primary']] }] },
  { path: 'bantuan', back: true, head: ['Tiket Bantuan'], live: { path: '/api/v1/tickets', empty: 'Belum ada tiket.', item: (x) => [x.subject, x.category, `#${x.status}`] }, blocks: [
    card([{ t: 'chat', items: [['Anda', '09:14', 'Pin lokasi di Jl. Kaliurang meleset ±250 m dari gerbang rumah.', 'mine'], ['Admin Cabang', '09:22', 'Terima kasih Kak Raka, sedang kami verifikasi.']] }], { title: 'Kendala titik GPS rumah siswa bergeser', badge: '#Memproses' }),
    card([{ t: 'pick', label: 'Kategori', items: ['Jadwal', 'Presensi', 'Honor', 'Akun', 'Teknis'] }, { t: 'form', submit: '*Kirim Tiket Bantuan', fields: [['Subjek Kendala', ''], ['Deskripsi Singkat', '', 'area']] }], { title: 'Buat Tiket Baru' })] },
];

export const keluarga = [
  { path: '', head: ['Halo, Ibu Sari', 'Fajar Pratama · 9 SMP'], blocks: [
    card([{ t: 'kv', rows: [['Home Visit · Sesi berikutnya', '#Terjadwal']] }, { t: 'title', text: 'Matematika · Tentor Raka Wijaya', sub: 'Mulai 16:00 · Jl. Kaliurang Km 5 No. 12, Sleman' }, { t: 'buttons', items: ['*Detail Sesi'], links: ['/keluarga/sesi'] }, { t: 'buttons', block: true, items: ['Ajukan Reschedule'] }], { accent: true }),
    { t: 'grid', cols: 2, items: [card([{ t: 'big', value: '4 / 12', sub: 'Sisa kuota sesi' }, { t: 'progress', label: 'Segera perpanjang', value: '', pct: 33, tone: 'warning' }]), card([{ t: 'big', value: '100%', sub: '8 dari 8 sesi hadir bulan ini' }])] },
    card([{ t: 'kv', rows: [['Paket Reguler 12 Sesi', '`Rp1.200.000'], ['Jatuh tempo', '30 Des 2026']] }, { t: 'buttons', block: true, items: ['*Bayar Sekarang'] }], { title: 'Tagihan Jatuh Tempo', badge: '`INV-2612-0108' }),
    card([{ t: 'note', text: '"Fajar sudah lancar menyamakan penyebut. Pertemuan depan lanjut perkalian pecahan."' }], { title: 'Evaluasi Terbaru dari Tentor', badge: '#Skor 4/5|success' })] },
  { path: 'jadwal', head: ['Jadwal'], live: { path: '/api/v1/families/me/reports', empty: 'Belum ada sesi.', item: (r) => [r.subject_name || 'Sesi', r.starts_at && hhmm(r.starts_at), r.status && `#${r.status}`] }, blocks: [
    { t: 'tabs', items: [['Kalender', [{ t: 'dates', items: week }, { t: 'label', text: 'Senin, 28 Desember 2026' }, { t: 'list', boxed: true, chevron: true, links: ['/keluarga/sesi'], items: [['Matematika · Raka Wijaya', 'Home Visit · #Terjadwal', '`16:00'], ['Fisika · Nadia Putri', 'Online · #Perlu konfirmasi', '`19:00'], ['Bahasa Inggris · Dimas Arya', 'Di Cabang · #ON_HOLD (kuota habis)', '`14:00']] }, { t: 'text', muted: true, text: 'Ketuk sesi terjadwal untuk rincian alamat atau mengajukan perubahan jadwal.' }]], ['Kontrak aktif', [{ t: 'list', boxed: true, items: [['Matematika · Reguler 12 Sesi', 'Sen & Kam 16:00', '#Aktif']] }]], ['Reschedule', [{ t: 'list', boxed: true, items: [['Fisika 30 Des → 2 Jan', 'Diajukan orang tua', '#Menunggu']] }]]] }] },
  { path: 'sesi', back: true, head: ['Matematika', 'Sen, 28 Des 2026 · 16:00–17:30'], blocks: [
    { t: 'kv', rows: [['Lokasi', 'Jl. Kaliurang Km 5 No. 12, Sleman'], ['Tentor', 'Raka Wijaya · 4,9 ★ (42)'], ['Durasi', '`90 menit']] },
    card([{ t: 'timeline', items: [['Jadwal terkonfirmasi', true], ['Check-in GPS tentor (menunggu)', false], ['Evaluasi 45 detik (setelah sesi)', false]] }], { title: 'Linimasa Sesi' }),
    card([{ t: 'stars' }, { t: 'text', muted: true, text: 'Tersedia setelah sesi selesai.' }], { title: 'Ulasan untuk tentor' }), { t: 'buttons', block: true, items: ['*Konfirmasi jadwal tentatif', 'Ajukan reschedule atau izin'] }] },
  { path: 'perkembangan', head: ['Perkembangan', 'Fajar · Matematika'], blocks: [
    { t: 'stats', cols: 3, items: [['Skor paham', '4,2/5'], ['Rata-rata latihan', '85'], ['Kehadiran Des', '8/8', null, 'success']] },
    { t: 'chart', title: 'Nilai latihan · 5 sesi terakhir', badge: '#+13 poin|success', kind: 'line', data: [72, 78, 80, 88, 85], labels: ['2 Des', '7 Des', '11 Des', '14 Des', '21 Des'] },
    { t: 'label', text: 'Riwayat Evaluasi' }, { t: 'list', boxed: true, items: [['21 Des · Bab 3: Pecahan & Aljabar', '"Sudah lancar menyamakan penyebut."', '85 · 4/5'], ['14 Des · Bab 2: KPK & FPB', '"Perlu latihan tambahan pada soal cerita."', '78 · 3/5']] }] },
  { path: 'tagihan', head: ['Tagihan'], blocks: [
    { t: 'tabs', items: [['Menunggu (1)', [card([{ t: 'big', value: 'Rp1.200.000', sub: 'Paket Reguler 12 Sesi · Matematika (9 SMP)' }, { t: 'text', muted: true, text: 'QRIS atau Virtual Account (BCA, BRI, Mandiri)' }, { t: 'buttons', block: true, items: ['*Bayar sekarang'] }], { title: 'INV-2612-0108', badge: '#Jatuh tempo 30 Des|warning', accent: true }), { t: 'label', text: 'Pembayaran terakhir' }, { t: 'list', boxed: true, items: [['INV-2611-0074 · Reguler 12 Sesi', 'QRIS · 28 Nov 2026 · #Lunas', '`Rp1.200.000', 'PDF'], ['INV-2610-0031 · Reguler 12 Sesi', 'VA BCA · 29 Okt 2026 · #Lunas', '`Rp1.200.000', 'PDF']] }, { t: 'text', muted: true, text: 'Verifikasi otomatis. Kuota sesi bertambah setelah lunas.' }]], ['Riwayat lunas (3)']] }] },
  { path: 'akun', head: ['Akun'], blocks: [
    { t: 'title', text: 'Sari Pratiwi', sub: '+62812••••7789' }, { t: 'label', text: 'Anak terdaftar' }, { t: 'list', boxed: true, items: [['Fajar Pratama · Kelas 9 SMP', null, '#Aktif'], ['+ Hubungkan anak lain']] },
    { t: 'label', text: 'Notifikasi WhatsApp' }, { t: 'toggles', items: [['Pengingat jadwal H-1 & 2 jam', true], ['Laporan evaluasi 45 detik', true], ['Status tagihan & pembayaran', true]] },
    { t: 'label', text: 'Lainnya' }, { t: 'list', boxed: true, chevron: true, items: [['Notifikasi', null, '2'], ['Tiket bantuan']] }, { t: 'buttons', block: true, items: ['!Keluar dari akun'] }] },
];

export const belajar = [
  { path: '', head: ['Fajar Pratama', 'Kelas 9 SMP · Bimbel Cendekia Nusantara'], blocks: [
    card([{ t: 'label', text: 'Sesi berikutnya · Home Visit' }, { t: 'title', text: '16:00 · Matematika', sub: 'Tentor Raka Wijaya · Jl. Kaliurang Km 5, Sleman' }, { t: 'kv', rows: [['Status', '#Terjadwal']] }, { t: 'buttons', items: ['*Detail sesi'], links: ['/belajar/sesi'] }]),
    { t: 'stats', cols: 2, items: [['Kehadiran Des', '8/8', '100% hadir', 'success'], ['Rata-rata latihan', '85', 'Skor paham 4,2/5']] },
    { t: 'label', text: 'Agenda hari ini' }, { t: 'list', boxed: true, chevron: true, items: [['19:00 Fisika · Nadia Putri', 'Online · #Terjadwal']] },
    card([{ t: 'text', text: '"Fajar sudah lancar menyamakan penyebut. Pertemuan depan lanjut perkalian pecahan."' }, { t: 'buttons', items: ['Buka semua materi'] }], { title: 'Catatan · 21 Des · Matematika', badge: '4/5' })] },
  { path: 'jadwal', head: ['Jadwal'], blocks: [{ t: 'tabs', items: [['Kalender', [{ t: 'dates', items: week }, { t: 'label', text: 'Senin, 28 Desember 2026' }, { t: 'list', boxed: true, chevron: true, links: ['/belajar/sesi'], items: [['Matematika · Raka Wijaya', 'Home Visit · #Terjadwal', '`16:00'], ['Fisika · Nadia Putri', 'Online · #Terjadwal · tautan aktif', '`19:00'], ['Bahasa Inggris · Dimas Arya', 'Ruang B2 · #Hadir (check-in 09:56)', '`10:00']] }]], ['Kelas aktif', [{ t: 'list', boxed: true, items: [['Matematika', 'Sen & Kam · Raka Wijaya', '#Aktif']] }]]] }] },
  { path: 'sesi', back: true, head: ['Matematika', 'Sen, 21 Des 2026 · 16:00–17:30'], blocks: [
    { t: 'kv', rows: [['Tentor', 'Raka Wijaya'], ['Status absensi', 'Hadir · dicatat 15:58 WIB'], ['Lokasi', 'Jl. Kaliurang Km 5 No. 12, Sleman'], ['Durasi', '`90 menit']] },
    card([{ t: 'timeline', items: [['Check-in GPS tentor (15:58 WIB)', true], ['Evaluasi 45 detik selesai', true], ['Umpan balik siswa (menunggu)', false]] }], { title: 'Linimasa Sesi' }),
    card([{ t: 'stars' }, { t: 'form', submit: '*Kirim umpan balik', fields: [['Catatan atau bagian yang masih bingung (opsional)', '', 'area']] }], { title: 'Umpan Balik Sesi', sub: 'Bagaimana sesi belajar hari ini?' })] },
  { path: 'materi', head: ['Belajar'], blocks: [{ t: 'pick', items: ['Semua', 'Matematika', 'Fisika', 'B. Inggris'], active: 1 }, { t: 'tabs', items: [['Progres & Try Out', [{ t: 'stats', cols: 4, items: [['Hadir', '8', null, 'success'], ['Izin', '0', null, 'warning'], ['Sakit', '0'], ['Alpa', '0', null, 'danger']] }, { t: 'chart', title: 'Nilai latihan · 5 sesi terakhir', kind: 'line', data: [72, 78, 80, 85, 88], labels: ['24 Nov', '28 Nov', '7 Des', '14 Des', '20 Des'] }, { t: 'label', text: 'Riwayat try out & nilai' }, { t: 'list', boxed: true, items: [['Try Out SMP #2 — Matematika', '20 Des 2026 · Skor paham 4/5', '88'], ['Evaluasi Bab 3: Pecahan', '14 Des 2026 · Skor paham 4/5', '85'], ['Try Out SMP #1 — Matematika', '28 Nov 2026 · Skor paham 3/5', '78']] }]], ['Materi & Catatan', [{ t: 'list', boxed: true, chevron: true, items: [['Bab 3: Pecahan & Aljabar', 'Catatan tentor + 2 foto'], ['Bab 2: KPK & FPB', 'Catatan tentor']] }]]] }] },
  { path: 'akun', head: ['Akun'], blocks: [
    { t: 'title', text: 'Fajar Pratama', sub: 'fajar.pratama' }, { t: 'label', text: 'Info belajar' }, { t: 'kv', rows: [['Jenjang', '9 SMP'], ['Kurikulum', 'Merdeka'], ['Bimbel', 'Bimbel Cendekia Nusantara']] },
    { t: 'label', text: 'Pengingat belajar' }, { t: 'toggles', items: [['Pengingat jadwal sebelum sesi', true], ['Notifikasi catatan & materi baru', true], ['Pengingat umpan balik sesi', true]] },
    { t: 'list', boxed: true, chevron: true, items: [['Notifikasi', null, '1'], ['Hubungi admin / bantuan']] }, { t: 'buttons', block: true, items: ['!Keluar dari akun'] }] },
];
