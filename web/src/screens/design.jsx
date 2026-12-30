// Rute aplikasi -> halaman desain di public/desain.
const admin = (name) => `${name}_admin_manajer`;
const superAdmin = (name) => `${name}_super_admin`;

export const DESIGN = {
  '/': 'dashboard_owner', '/prospek': 'prospek_crm', '/kontrak': 'kontrak_kelas', '/bursa': 'bursa_order', '/jadwal': 'jadwal_sesi',
  '/presensi': 'monitor_presensi', '/jurnal': 'jurnal_evaluasi', '/akun': 'akun_saya',

  '/admin': admin('dasbor_operasional'), '/admin/prospek': admin('prospek_trial'), '/admin/kontrak': admin('kontrak_kelas'),
  '/admin/bursa': admin('bursa_order'), '/admin/jadwal': admin('jadwal_sesi'), '/admin/presensi': admin('monitor_presensi'),
  '/admin/jurnal': 'jurnal_evaluasi', '/admin/akun': 'akun_saya', '/admin/tentor': admin('tentor'), '/admin/keluarga': admin('keluarga_siswa'),
  '/admin/akademik': admin('master_akademik'), '/admin/cabang': admin('cabang_ruangan'), '/admin/tagihan': admin('kuota_tagihan'),
  '/admin/payroll': admin('payroll_tentor'), '/admin/komunikasi': admin('komunikasi_laporan'),

  '/konsol': superAdmin('dasbor_platform'), '/konsol/tenant': superAdmin('manajemen_tenant_onboarding'),
  '/konsol/paket': superAdmin('paket_tagihan_feature_flags_domain'), '/konsol/invoice': superAdmin('tagihan_langganan'),
  '/konsol/flag': superAdmin('feature_flags'), '/konsol/domain': superAdmin('domain_ssl'),
  '/konsol/whatsapp': superAdmin('kanal_whatsapp_log_pengiriman'), '/konsol/master': superAdmin('master_data_global'),
  '/konsol/pengumuman': superAdmin('pengumuman_platform_changelog'), '/konsol/tiket': superAdmin('tiket_dukungan'),
  '/konsol/monitor': superAdmin('pemantauan_sistem'), '/konsol/backup': superAdmin('backup_ekspor_data'), '/konsol/tim': superAdmin('tim_internal'),
  '/konsol/error': 'super_admin_2fa_error_global',

  '/profil': 'profil_publik_pendaftaran', '/karir': 'karir_lowongan_tentor', '/setup': 'wizard_setup_awal_lembaga_owner',

  '/tentor': 'beranda_tentor_pwa', '/tentor/jadwal': 'jadwal_kbm_tentor_pwa', '/tentor/bursa': 'bursa_kelas_tentor_pwa',
  '/tentor/pendapatan': 'pendapatan_tentor_pwa', '/tentor/akun': 'akun_profil_tentor_pwa', '/tentor/sesi': 'detail_sesi_tentor_pwa',
  '/tentor/check-in': 'check_in_gps_swafoto_tentor_pwa', '/tentor/evaluasi': 'evaluasi_cepat_45_detik_tentor_pwa',
  '/tentor/notifikasi': 'notifikasi_tentor_pwa', '/tentor/bantuan': 'tiket_bantuan_tentor_pwa',

  '/keluarga': 'beranda_keluarga_pwa', '/keluarga/jadwal': 'jadwal_les_keluarga_pwa', '/keluarga/sesi': 'detail_sesi_keluarga_pwa',
  '/keluarga/perkembangan': 'perkembangan_belajar_keluarga_pwa', '/keluarga/tagihan': 'tagihan_pembayaran_keluarga_pwa',
  '/keluarga/akun': 'akun_keluarga_pwa', '/keluarga/masuk': 'login_otp_whatsapp_keluarga_pwa',

  '/belajar': 'beranda_belajar_pwa', '/belajar/jadwal': 'jadwal_saya_belajar_pwa', '/belajar/sesi': 'detail_sesi_belajar_pwa',
  '/belajar/materi': 'belajar_belajar_pwa', '/belajar/akun': 'akun_belajar_pwa', '/belajar/masuk': 'login_aktivasi_siswa_belajar_pwa',
};

// Label tautan/tombol di desain -> tujuan, per bagian aplikasi. "kembali" = ikon panah kembali.
const office = {
  dashboard: '', 'dasbor operasional': '', 'prospek (crm)': '/prospek', 'prospek & trial': '/prospek', 'kontrak kelas': '/kontrak',
  'bursa order': '/bursa', 'jadwal & sesi': '/jadwal', 'monitor presensi': '/presensi', 'jurnal & evaluasi': '/jurnal', 'akun saya': '/akun',
  tentor: '/tentor', 'keluarga & siswa': '/keluarga', 'master akademik': '/akademik', 'cabang & ruangan': '/cabang',
  'kuota & tagihan': '/tagihan', 'payroll tentor': '/payroll', 'komunikasi & laporan': '/komunikasi',
  'lihat crm': '/prospek', 'detail crm': '/prospek', 'semua sesi': '/jadwal', 'lihat bursa': '/bursa', 'buka bursa': '/bursa',
  'buka monitor': '/presensi', 'tinjau jadwal': '/jadwal', 'lihat jurnal': '/jurnal', 'kunci jadwal': '/kontrak', 'input prospek': '/prospek',
};
const platform = {
  'dasbor platform': '', 'manajemen tenant': '/tenant', 'paket & kuota': '/paket', 'tagihan langganan': '/invoice', 'feature flags': '/flag',
  'domain & ssl': '/domain', 'kanal whatsapp': '/whatsapp', 'master data global': '/master', 'pengumuman & changelog': '/pengumuman',
  'tiket dukungan': '/tiket', 'pemantauan & audit log': '/monitor', 'backup & ekspor data': '/backup', 'tim internal arkela': '/tim',
};
const tentor = { beranda: '', jadwal: '/jadwal', bursa: '/bursa', pendapatan: '/pendapatan', akun: '/akun', 'check-in gps & swafoto': '/check-in', 'detail sesi': '/sesi', 'detail & check-in': '/sesi', 'isi sekarang': '/evaluasi', notifikasi: '/notifikasi', 'tiket bantuan': '/bantuan', kembali: '' };
const keluarga = { beranda: '', jadwal: '/jadwal', perkembangan: '/perkembangan', tagihan: '/tagihan', akun: '/akun', 'detail sesi': '/sesi', 'bayar sekarang': '/tagihan', 'lihat semua perkembangan': '/perkembangan', 'lihat rincian': '/tagihan', 'verifikasi & masuk': '', kembali: '' };
const belajar = { beranda: '', jadwal: '/jadwal', belajar: '/materi', akun: '/akun', 'detail sesi': '/sesi', 'lihat jadwal': '/jadwal', 'buka semua materi': '/materi', masuk: '', kembali: '' };
const site = { masuk: '/masuk', 'karir tentor': '/karir', program: '/profil', 'lowongan tentor': '/karir', 'simpan & lanjutkan nanti': '/' };

// Layar yang hanya ada di bagian Admin; Owner memakainya juga.
const ADMIN_ONLY = ['/tentor', '/keluarga', '/akademik', '/cabang', '/tagihan', '/payroll', '/komunikasi'];

const clean = (text) => text.toLowerCase().replace(/[→←>+]/g, '').replace(/\s*\(\d+\)$/, '').replace(/\s+\d+$/, '').trim();

export function targetOf(route, { label, aria, icon, href = '' }, owner = false) {
  const text = clean(label);
  const back = icon === 'arrow_back' || /^kembali/i.test(aria || text);
  if (route === '/konsol/error' && text === 'ganti akun') return '/konsol/masuk';
  if (route.startsWith('/konsol')) return text in platform ? `/konsol${platform[text]}` : null;
  for (const [base, map] of [['/tentor', tentor], ['/keluarga', keluarga], ['/belajar', belajar]]) {
    if (route !== base && !route.startsWith(`${base}/`)) continue;
    if (icon === 'notifications' && base === '/tentor') return '/tentor/notifikasi';
    const key = back ? 'kembali' : text in map ? text : Object.keys(map).find((k) => k.length > 6 && text.startsWith(k));
    return key === undefined ? null : `${base}${map[key]}` || '/';
  }
  if (route === '/profil' || route === '/karir' || route === '/setup') {
    // Ekspor desain menautkan antarhalaman lewat nama berkas aslinya.
    if (href.startsWith('../')) return href.includes('TenantLogin') ? '/masuk' : href.includes('PublicProfileHome') ? '/profil' : site[text] ?? null;
    return site[text] ?? null;
  }
  if (!(text in office)) return null;
  const path = office[text];
  // Owner yang membuka layar Admin kembali ke layar Owner lewat menu.
  const base = ADMIN_ONLY.includes(path) || (route.startsWith('/admin') && !owner) ? '/admin' : '';
  return `${base}${path}` || '/';
}
