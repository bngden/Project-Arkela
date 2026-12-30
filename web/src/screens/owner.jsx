// Layar back-office Owner. Isi `blocks` mengikuti desain; `live` dipakai bila data server tersedia.
const days = (n) => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(n));
const time = (n) => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(n));
const MODE = { home_visit: 'Home Visit', branch: 'Tatap Muka', online: 'Online' };

export const LIVE = {
  contracts: {
    path: '/api/v1/contracts?limit=100', empty: 'Belum ada kontrak.',
    cols: ['Kode Kontrak', 'Mode', 'Jadwal', 'Mulai', 'Status'],
    row: (c) => [`\`${c.code}`, MODE[c.mode] || c.mode, c.schedule_type, c.start_date && days(c.start_date), `#${c.status}`],
  },
  orders: {
    path: '/api/v1/job-orders?limit=100', empty: 'Belum ada tiket bursa.',
    cols: ['Kode', 'Mapel', 'Kecamatan', 'Mode', 'Status'],
    row: (o) => [`\`${o.code}`, `${o.subjects_text}\n${o.level_text}`, o.district, MODE[o.mode] || o.mode, `#${o.status}`],
  },
  sessions: {
    path: '/api/v1/sessions?limit=100', empty: 'Belum ada sesi.',
    cols: ['Waktu', 'Mode', 'Siswa', 'Status'],
    row: (s) => [time(s.starts_at), MODE[s.mode] || s.mode, `${s.student_ids?.length || 0} siswa`, `#${s.status}`],
  },
  attendance: {
    path: '/api/v1/attendances/monitor', empty: 'Belum ada presensi hari ini.',
    cols: ['Sesi', 'Waktu', 'Mode', 'Status'],
    row: (s) => [`\`${String(s.session_id || s.id).slice(-8)}`, s.starts_at && time(s.starts_at), MODE[s.mode] || s.mode, `#${s.status || s.session_status}`],
  },
};

export const dashboardDemo = [
  { t: 'stats', items: [['Prospek Baru', '18', '+4 minggu ini', 'info', 'person_add'], ['Kontrak Terbuka', '6', 'Belum punya tentor / tentatif', 'warning', 'pending_actions'], ['Tiket Bursa Aktif', '4', '14 pelamar menunggu review', 'primary', 'assignment_ind'], ['Sesi Hari Ini', '32', '2 anomali presensi perlu ditinjau', 'danger', 'event_available']] },
  { t: 'split', main: [{ t: 'table', title: 'Ringkasan Sesi & Presensi Hari Ini', sub: 'Pantauan sesi berjalan, laporan masuk, dan deviasi lokasi.', link: 'Semua Sesi', cols: ['Waktu', 'Siswa / Mapel', 'Mode', 'Tentor', 'Status', 'Aksi'], rows: [
    ['`14.00', 'Nadia Putri\nMatematika SMA\n`JKS-2612-0042', 'Home Visit', 'Budi Santoso', '#Anomali: OUT_OF_RADIUS', '>Tinjau'],
    ['`15.30', 'Rafi Pratama\nFisika UTBK\n`SLM-2612-0118', 'Online', 'Dewi Anggraini', '#Berlangsung', '>Tinjau'],
    ['`13.00', 'Alya Kusuma\nB. Inggris\n`JKS-2612-0039', 'Tatap Muka', 'Hendra Wijaya', '#Selesai & Lapor', '>Tinjau'],
    ['`10.30', 'Kevin Halim\nKimia SMA\n`SLM-2612-0104', 'Home Visit', 'Fajar Nugroho', '#Disputed', '>Tinjau'],
    ['`16.00', 'Siti Rahma\nIPA SMP\n`JKS-2612-0051', 'Tatap Muka', 'Larasati Putri', '#Berlangsung', '>Tinjau']] }],
  side: [{ t: 'card', title: 'Perlu Tindak Lanjut', sub: 'Prioritas tindakan operasional hari ini.', badge: '#8 Item', blocks: [{ t: 'list', items: [
    ['2 Presensi Anomali Menunggu Review', 'Deviasi GPS > 150 m & sengketa', null, 'Buka Monitor', 'wrong_location', 'danger'],
    ['3 Pengajuan Pindah Jadwal', 'Reschedule oleh tentor & siswa', null, 'Tinjau Jadwal', 'event_repeat', 'warning'],
    ['2 Evaluasi Skor Pemahaman < 3', 'Perlu penyesuaian materi siswa', null, 'Lihat Jurnal', 'rate_review', 'info'],
    ['1 Kontrak Menunggu Kunci Jadwal', 'Tentor ditetapkan, slot tentatif', null, 'Kunci Jadwal', 'lock_clock', 'primary']] }] }] },
  { t: 'grid', items: [
    { t: 'card', title: 'Pipeline Prospek Ringkas', sub: 'Distribusi 18 prospek aktif berdasarkan tahapan CRM.', link: 'Detail CRM', blocks: [{ t: 'chart', bare: true, kind: 'bar', data: [7, 5, 4, 2], labels: ['Baru', 'Dihubungi', 'Trial', 'Konversi'] }] },
    { t: 'card', title: 'Status Tiket Bursa Order Terbaru', sub: 'Lowongan kebutuhan tentor yang siap ditinjau dan ditetapkan.', link: 'Lihat Bursa', blocks: [{ t: 'list', boxed: true, items: [
      ['Depok · Matematika SMA', 'Home Visit · 2x/minggu', '#5 Pelamar', 'Tetapkan'], ['Kebayoran Baru · IPA SMP', 'Tatap Muka · 3x/minggu', '#6 Pelamar', 'Tetapkan'], ['Mlati · Fisika & Kimia', 'Online · 2x/minggu', '#3 Pelamar', 'Tetapkan']] }] }] },
];

export const leadsDemo = [
  { t: 'filters', search: 'Cari nama orang tua / siswa...', selects: ['Cabang: Semua', 'Sumber: Semua', 'Status: Semua'] },
  { t: 'kanban', cols: [
    ['Baru', 'new', [['Ibu Anita Wijaya · Bima (Kelas 5 SD)', ['Website', 'Sleman'], 'Matematika · Home Visit', 'Masuk via form web profil, minta jadwal sore.'], ['Bapak Hendro Susilo · Tara (Kelas 11 SMA)', ['Instagram', 'Jakarta Selatan'], 'Fisika · Online', 'DM promo UTBK, menunggu balasan admin.'], ['Ibu Maya Lestari · Raka (Kelas 9 SMP)', ['Rujukan', 'Sleman'], 'IPA & Matematika · Tatap Muka', 'Direkomendasikan wali murid Nadia Putri.']]],
    ['Dihubungi', 'contacted', [['Bapak Arif Rahman · Zaki (Kelas 10 SMA)', ['Walk-in', 'Sleman'], 'Kimia · Tatap Muka', 'Sudah kirim pricelist, minat trial hari Rabu.', 'Jadwalkan Trial'], ['Ibu Dewi Kartika · Sinta (Kelas 7 SMP)', ['Website', 'Jakarta Selatan'], 'Bahasa Inggris · Home Visit', 'Konfirmasi alamat Kemang & preferensi tentor.', 'Jadwalkan Trial']]],
    ['Trial Dijadwalkan', 'trial', [['Ibu Ratna Sari · Naufal (Kelas 8 SMP)', ['Website', 'Sleman'], 'Matematika · Home Visit', 'Sesi trial selesai bersama Tentor Budi Santoso.', '*Isi Evaluasi Trial'], ['Ibu Siska Amelia · Kayla (Kelas 6 SD)', ['Instagram', 'Jakarta Selatan'], 'Matematika & IPA · Home Visit', 'Dijadwalkan besok 15.30 WIB.', 'Isi Evaluasi Trial']]],
    ['Konversi', 'converted', [['Bapak Darmawan · Fajar (Kelas 12 SMA)', ['Rujukan', 'Sleman'], 'Matematika UTBK · Online', 'Setuju Paket Intensif 12 Sesi. Draf kontrak dibuat.']]]] },
];

const contractSide = { t: 'card', title: 'JKS-2612-0042', badge: '#Open', blocks: [
  { t: 'kv', rows: [['Cabang', 'Jakarta Selatan'], ['Siswa', 'Fajar Pratama (Kelas 9 SMP)'], ['Mode & Tipe Jadwal', 'Home Visit · Tetap (fixed)'], ['Pola Jadwal', 'Senin & Kamis, 16:00–17:30'], ['Tarif/Sesi Snapshot', '`Rp 120.000']] },
  { t: 'buttons', block: true, items: ['*Publikasikan ke Bursa Order', 'Kunci Jadwal Tentatif & Bangkitkan Sesi', 'Ubah Tentor / Harga (Wajib Alasan)', '!Batalkan Kontrak'] },
  { t: 'label', text: 'Riwayat Status' }, { t: 'timeline', items: [['14 Des 09:10 · Dibuat, status Open', true]] }] };

export const owner = [
  { path: 'kontrak', title: 'Kontrak Kelas', actions: ['*Buat Kontrak'], live: LIVE.contracts, blocks: [
    { t: 'filters', search: 'Cari kode kontrak / nama siswa...', selects: ['Status: Semua', 'Cabang: Semua', 'Tentor: Semua'] },
    { t: 'chips', items: ['Open (Tanpa Tentor): 6', 'Tentatif (Jadwal Belum Kunci): 4', 'Aktif: 48'] },
    { t: 'split', main: [{ t: 'table', pick: true, cols: ['Kode Kontrak', 'Siswa & Keluarga', 'Paket / Mapel', 'Mode', 'Tentor', 'Jadwal', 'Status'], rows: [
      ['`JKS-2612-0042', 'Fajar Pratama\nKel. Budi', 'Reguler 8 Sesi\nMatematika', 'Home Visit', 'Belum ditetapkan', 'Sen & Kam\n`16:00–17:30', '#Open'],
      ['`SLM-2612-0018', 'Nadia Putri\nKel. Hartono', 'Intensif 12 Sesi\nFisika UTBK', 'Online', 'Dewi Anggraini', 'Sel & Jum\n`18:30–20:00', '#Tentatif'],
      ['`SLM-2612-0015', 'Alya Kusuma\nKel. Alya', 'Reguler 8 Sesi\nB. Inggris', 'Tatap Muka', 'Hendra Wijaya', 'Rab & Sab\n`15:00–16:30', '#Aktif'],
      ['`JKS-2612-0037', 'Rafi Pratama\nKel. Pratama', 'Privat SMA\nKimia', 'Home Visit', 'Budi Santoso', 'Sen & Rab\n`16:30–18:00', '#Aktif'],
      ['`SLM-2611-0094', 'Kevin Halim\nKel. Halim', 'Reguler 8 Sesi\nMatematika', 'Home Visit', 'Belum ditetapkan', 'Sel & Kam\n`15:30–17:00', '#Dibatalkan']] }], side: [contractSide] }] },
  { path: 'bursa', title: 'Bursa Order', sub: 'Publikasikan tiket lowongan, salin format siaran WA, dan tetapkan tentor', live: LIVE.orders, blocks: [
    { t: 'chips', items: ['Semua (10)', 'Terbuka (4)', 'Terisi (5)', 'Kedaluwarsa (1)'], active: 1 },
    { t: 'split', ratio: 'minmax(0,1fr) minmax(0,1.5fr)', main: [{ t: 'list', active: 0, items: [
      ['Matematika · SMA Kelas 11', 'Kec. Depok, Sleman\nSel & Jum, 16:00–17:30 · Home Visit', '#5 Pelamar'], ['Fisika · SMA Kelas 12 (UTBK)', 'Kec. Mlati, Sleman\nSen & Rab, 18:30–20:00 · Online', '#2 Pelamar'], ['Kimia · SMA Kelas 10', 'Kec. Kebayoran Baru, Jaksel\nKam & Sab, 15:00–16:30 · Home Visit', '#0 Pelamar'], ['Bahasa Inggris · SMP Kelas 8', 'Kec. Ngaglik, Sleman\nRab & Sab, 16:00–17:30 · Tatap Muka', '#Terisi']] }],
    side: [{ t: 'card', title: 'Matematika SMA · Kec. Depok', badge: '`JKS-042', blocks: [
      { t: 'buttons', items: ['Salin Format Siaran WA'] }, { t: 'note', tone: 'success', text: 'PRATINJAU: "Lowongan Tentor Arkela | Kode: JKS-042 | Mapel: Matematika SMA | Area: Depok | Jadwal: Sel & Jum 16:00"' },
      { t: 'table', title: 'Pelamar Tersaring & Terurut', cols: ['Tentor', 'Jarak', 'Rating', 'Beban', 'Cek Bentrok', 'Aksi'], rows: [['Raka Wijaya\nS1 Pend. Matematika', '`2,4 km', '★ 4,9', '4 kontrak', '#Aman', '>Tetapkan'], ['Nadia Putri\nS1 Teknik Industri', '`3,1 km', '★ 4,8', '5 kontrak', '#Aman', '>Tetapkan'], ['Bagas Santoso\nS1 Matematika Murni', '`1,8 km', '★ 4,7', '6 kontrak', '#Bentrok', '—'], ['Dewi Lestari\nS1 Pend. Matematika', '`4,5 km', '★ 4,8', '3 kontrak', '#Aman', '>Tetapkan']] },
      { t: 'note', icon: 'bolt', text: 'Setelah tentor ditetapkan, tiket otomatis berstatus Terisi, lamaran lain ditolak, dan tiket hilang dari Bursa Tentor.' }] }] }] },
  { path: 'jadwal', title: 'Jadwal & Sesi', sub: 'Monitor jadwal aktif, substitusi tentor 1-klik, dan persetujuan pindah jadwal', actions: ['Pengajuan Pindah Jadwal'], live: LIVE.sessions, blocks: [
    { t: 'filters', selects: ['14 Des – 20 Des 2026', 'Cabang: Semua', 'Tentor: Semua', 'Status: Semua'] },
    { t: 'split', main: [{ t: 'table', pick: true, title: 'Daftar Sesi Terjadwal', badge: '#Minggu 50', cols: ['Waktu', 'Kontrak & Siswa', 'Mapel & Mode', 'Tentor', 'Status'], rows: [
      ['14 Des · `16:00–17:30', '`JKS-2612-0042\nFajar Pratama', 'Matematika\nHome Visit', 'Raka Wijaya', '#Terjadwal'], ['14 Des · `18:30–20:00', '`JKS-2612-0039\nKirana Dewi', 'Fisika\nTatap Muka', 'Nadia Putri', '#Terjadwal'], ['15 Des · `15:30–17:00', '`JKS-2612-0035\nBima Aditya', 'Bahasa Inggris\nHome Visit', 'Dewi Lestari\n#Substitusi', '#Terjadwal'], ['15 Des · `17:00–18:30', '`JKS-2612-0028\nSalsa Nabila', 'Kimia\nOnline', 'Bagas Santoso', '#Rescheduled'], ['14 Des · `13:00–14:30', '`JKS-2612-0021\nRafi Akbar', 'Matematika\nTatap Muka', 'Raka Wijaya', '#Selesai']] }],
    side: [{ t: 'card', title: 'Detail & Aksi Sesi Terpilih', badge: '#Terjadwal', blocks: [{ t: 'kv', rows: [['Tentor', 'Raka Wijaya'], ['Siswa', 'Fajar Pratama'], ['Mode', 'Home Visit'], ['Alamat', 'Jl. Kaliurang KM 6,5, Sleman']] }, { t: 'buttons', block: true, items: ['Pindah Jadwal Sesi', 'Substitusi Tentor 1-Klik', '!Batalkan Sesi'] }] },
      { t: 'card', title: 'Antrean Pengajuan Izin / Pindah (3)', badge: '#Pending', blocks: [{ t: 'kv', rows: [['Tentor', 'Nadia Putri'], ['Jadwal baru', '16 Des · 18:30–20:00'], ['Alasan', 'Acara sekolah mendadak']] }, { t: 'buttons', items: ['+Setujui', '!Tolak'] }] }] }] },
  { path: 'presensi', title: 'Monitor Presensi', sub: 'Verifikasi geofence GPS, swafoto check-in, dan peninjauan anomali kehadiran', live: LIVE.attendance, blocks: [
    { t: 'filters', selects: ['Hari Ini · 14 Des 2026', 'Semua Cabang'], chips: ['Hanya Anomali (2)'] },
    { t: 'stats', items: [['Total Sesi Hari Ini', '32', null, 'primary', 'event'], ['Check-in Normal', '24', null, 'success', 'check_circle'], ['Perlu Review (Anomali)', '2', null, 'warning', 'location_off'], ['Disputed (Ditolak)', '1', null, 'danger', 'gpp_bad']] },
    { t: 'split', main: [{ t: 'table', pick: true, title: 'Log Presensi Sesi', badge: '#6 terbaru', cols: ['Waktu & Sesi', 'Tentor', 'Mode', 'Jarak GPS', 'Flag Anomali'], rows: [
      ['`16:04 · JKS-2612-0042\nFajar Pratama', 'Raka Wijaya', 'Home Visit', '`285 m', '#OUT_OF_RADIUS'], ['`13:02 · JKS-2612-0021\nRafi Akbar', 'Raka Wijaya', 'Tatap Muka', '`42 m', '#Normal'], ['`15:42 · JKS-2612-0035\nBima Aditya', 'Dewi Lestari', 'Home Visit', '`68 m', '#LATE'], ['`10:05 · JKS-2612-0018\nDika Mahendra', 'Bagas Santoso', 'Home Visit', '`1.420 m', '#MOCK_SUSPECTED'], ['`14:00 · JKS-2612-0028\nSalsa Nabila', 'Nadia Putri', 'Online', '— (Online)', '#OFFLINE_SYNC']] }],
    side: [{ t: 'card', title: 'Detail Verifikasi Presensi', sub: 'JKS-2612-0042 · Raka Wijaya', badge: '#OUT_OF_RADIUS', blocks: [{ t: 'grid', cols: 2, items: [{ t: 'map', label: '-7.7956, 110.3695' }, { t: 'photo', label: 'Foto check-in' }] }, { t: 'kv', rows: [['Device Time', '`2026-12-14T16:04:10+07:00'], ['Check-out', 'Belum / minimal 50% durasi'], ['Alasan Tentor', '"Gerbang rumah siswa ditutup, menunggu di pos satpam."']] }, { t: 'form', fields: [['Catatan Verifikasi', '', 'area']] }, { t: 'buttons', items: ['+Setujui Presensi', '!Tolak (Tandai Disputed)'] }] }] }] },
  { path: 'jurnal', title: 'Jurnal & Evaluasi', sub: 'Pantau materi mengajar, absensi siswa, dan skor pemahaman dari laporan 45 detik tentor', blocks: [
    { t: 'filters', search: 'Cari nama tentor...', selects: ['1 – 14 Des 2026', 'Semua Cabang', 'Semua Mapel'], chips: ['Tampilkan Skor < 3 Saja (4)'], active: -1 },
    { t: 'stats', items: [['Total Jurnal Masuk', '124', 'bulan ini', 'primary', 'assignment'], ['Rata-rata Skor Pemahaman', '4,1 / 5', null, 'success', 'trending_up'], ['Perlu Perhatian (Skor < 3)', '4', null, 'danger', 'warning']] },
    { t: 'split', main: [{ t: 'table', pick: true, title: 'Jurnal Sesi Terbaru', badge: '#6 laporan', cols: ['Tanggal & Sesi', 'Siswa', 'Mapel & Bab', 'Kehadiran', 'Skor Paham', 'Latihan', 'Tentor'], rows: [
      ['14 Des · 17:38\n`JKS-2612-0045', 'Bima Saputra', 'Matematika · Pecahan & Aljabar', '#Hadir', '2/5', '55', 'Raka Wijaya'], ['14 Des · 14:35\n`JKS-2612-0021', 'Rafi Akbar', 'Matematika · Persamaan Kuadrat', '#Hadir', '5/5', '92', 'Raka Wijaya'], ['14 Des · 15:32\n`JKS-2612-0028', 'Salsa Nabila', 'Kimia · Stoikiometri', '#Hadir', '4/5', '85', 'Nadia Putri'], ['13 Des · 19:45\n`JKS-2612-0031', 'Kirana Dewi', 'Fisika · Hukum Newton', '#Hadir', '2/5', '60', 'Nadia Putri'], ['12 Des · 17:20\n`JKS-2612-0012', 'Naya Putri', 'Biologi · Metabolisme Sel', '#Hadir', '5/5', '90', 'Bagas Santoso']] }],
    side: [{ t: 'card', title: 'Pratinjau Laporan Sesi', badge: '#Perlu perhatian', blocks: [{ t: 'kv', rows: [['Siswa', 'Bima Saputra (Kelas 8 SMP)'], ['Materi', 'Bab 3: Pecahan & Operasi Aljabar'], ['Tentor', 'Raka Wijaya'], ['Skor Pemahaman', '2 / 5'], ['Nilai Latihan', '55 / 100']] }, { t: 'note', text: 'Catatan materi: Penjumlahan dan pengurangan pecahan beda penyebut. Masih bingung menyamakan KPK.' }, { t: 'note', tone: 'warning', text: 'Catatan untuk orang tua: Bima fokus saat dijelaskan, disarankan mengulang 5 soal latihan dasar.' }, { t: 'grid', cols: 2, items: [{ t: 'photo', label: 'Latihan_01.jpg' }, { t: 'photo', label: 'Latihan_02.jpg' }] }] }] }] },
  { path: 'akun', title: 'Akun Saya', sub: 'Profil, keamanan, dan perangkat yang masuk', blocks: [
    { t: 'grid', items: [
      { t: 'card', title: 'Profil', blocks: [{ t: 'form', cols: 2, submit: '*Simpan Profil', fields: [['Nama lengkap', 'Rina Nirmala'], ['Email', 'rina@bimbelcendekia.id'], ['Nomor WhatsApp', '+62 812-0000-0000'], ['Peran', 'Owner']] }] },
      { t: 'card', title: 'Keamanan', blocks: [{ t: 'form', submit: '*Ubah Kata Sandi', fields: [['Kata sandi saat ini', '', 'password'], ['Kata sandi baru', '', 'password']] }, { t: 'label', text: 'Perangkat aktif' }, { t: 'list', boxed: true, items: [['Chrome · Windows', 'Perangkat ini', '#Aktif'], ['Safari · iPhone', '2 hari lalu', null, '!Cabut']] }] }] }] },
];
