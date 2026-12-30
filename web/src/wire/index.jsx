// Layar desain yang sudah tersambung ke server: rute -> pengisi halaman dan peran yang boleh.
import wireKontrak from './kontrak.jsx';
import wireBursa from './bursa.jsx';
import * as keluarga from './keluarga.jsx';
import * as tentor from './tentor.jsx';
import { wireKonsolDasbor, wireKonsolTenant, wireKonsolPaket } from './konsol.jsx';
import wireTagihanAdmin from './tagihan-admin.jsx';
import wirePayrollAdmin from './payroll-admin.jsx';
import wireKomunikasiAdmin from './komunikasi-admin.jsx';
import wireCabangAdmin from './cabang-admin.jsx';
import wireAkademikAdmin from './akademik-admin.jsx';
import wireTentorAdmin from './tentor-admin.jsx';
import wireKeluargaAdmin from './keluarga-admin.jsx';
import wireDasborAdmin from './dasbor-admin.jsx';
import wireProspekAdmin from './prospek-admin.jsx';
import wireJadwal from './jadwal.jsx';
import wireJadwalAdmin from './jadwal-admin.jsx';
import wirePresensi from './presensi.jsx';
import wireJurnal from './jurnal.jsx';

const PLATFORM = ['super_admin'];
const TUTOR = ['tutor'];
const PARENT = ['parent'];
const OFFICE = ['owner', 'admin'];

export const WIRED = {
  '/kontrak': { run: wireKontrak, roles: OFFICE },
  '/bursa': { run: wireBursa, roles: OFFICE },
  '/jadwal': { run: wireJadwal, roles: OFFICE },
  '/presensi': { run: wirePresensi, roles: OFFICE },
  '/jurnal': { run: wireJurnal, roles: OFFICE },
  '/admin/jurnal': { run: wireJurnal, roles: OFFICE },
  '/admin/kontrak': { run: wireKontrak, roles: OFFICE },
  '/admin/bursa': { run: wireBursa, roles: OFFICE },
  '/admin/jadwal': { run: wireJadwalAdmin, roles: OFFICE },
  '/admin/presensi': { run: wirePresensi, roles: OFFICE },
  '/admin': { run: wireDasborAdmin, roles: OFFICE },
  '/admin/prospek': { run: wireProspekAdmin, roles: OFFICE },
  '/admin/tentor': { run: wireTentorAdmin, roles: OFFICE },
  '/admin/keluarga': { run: wireKeluargaAdmin, roles: OFFICE },
  '/admin/cabang': { run: wireCabangAdmin, roles: OFFICE },
  '/admin/akademik': { run: wireAkademikAdmin, roles: OFFICE },
  '/admin/tagihan': { run: wireTagihanAdmin, roles: OFFICE },
  '/admin/payroll': { run: wirePayrollAdmin, roles: OFFICE },
  '/admin/komunikasi': { run: wireKomunikasiAdmin, roles: OFFICE },
  '/konsol': { run: wireKonsolDasbor, roles: PLATFORM },
  '/konsol/tenant': { run: wireKonsolTenant, roles: PLATFORM },
  '/konsol/paket': { run: wireKonsolPaket, roles: PLATFORM },
  '/tentor': { run: tentor.beranda, roles: TUTOR },
  '/tentor/jadwal': { run: tentor.jadwal, roles: TUTOR },
  '/tentor/bursa': { run: tentor.bursa, roles: TUTOR },
  '/tentor/pendapatan': { run: tentor.pendapatan, roles: TUTOR },
  '/tentor/akun': { run: tentor.akun, roles: TUTOR },
  '/tentor/sesi': { run: tentor.sesi, roles: TUTOR },
  '/tentor/notifikasi': { run: tentor.notifikasi, roles: TUTOR },
  '/tentor/bantuan': { run: tentor.bantuan, roles: TUTOR },
  '/tentor/check-in': { run: tentor.checkin, roles: TUTOR },
  '/tentor/evaluasi': { run: tentor.evaluasi, roles: TUTOR },
  '/keluarga/perkembangan': { run: keluarga.perkembangan, roles: PARENT },
  '/keluarga': { run: keluarga.beranda, roles: PARENT },
  '/keluarga/tagihan': { run: keluarga.tagihan, roles: PARENT },
};
