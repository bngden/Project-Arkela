// Layar desain yang sudah tersambung ke server: rute -> pengisi halaman dan peran yang boleh.
import wireKontrak from './kontrak.jsx';
import wireBursa from './bursa.jsx';
import * as keluarga from './keluarga.jsx';
import * as tentor from './tentor.jsx';
import { wireKonsolDasbor, wireKonsolTenant, wireKonsolPaket, wireKonsolInvoice } from './konsol.jsx';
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

import akun from './akun.jsx';
import * as belajar from './belajar.jsx';
import * as publik from './publik.jsx';

const PLATFORM = ['super_admin'];
const TUTOR = ['tutor'];
const PARENT = ['parent'];
const OFFICE = ['owner', 'admin'];
const STUDENT = ['student'];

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
  '/konsol/invoice': { run: wireKonsolInvoice, roles: PLATFORM },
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
  '/keluarga/jadwal': { run: keluarga.jadwal, roles: PARENT },
  '/keluarga/sesi': { run: keluarga.sesi, roles: PARENT },
  '/keluarga/akun': { run: keluarga.akun, roles: PARENT },
  '/belajar': { run: belajar.beranda, roles: STUDENT },
  '/belajar/jadwal': { run: belajar.jadwal, roles: STUDENT },
  '/belajar/sesi': { run: belajar.sesi, roles: STUDENT },
  '/belajar/materi': { run: belajar.materi, roles: STUDENT },
  '/belajar/akun': { run: belajar.akun, roles: STUDENT },
  '/belajar/masuk': { run: belajar.masuk },
  '/keluarga/masuk': { run: belajar.masukKeluarga },
  '/profil': { run: publik.profil },
  '/karir': { run: publik.karir },
  '/setup': { run: publik.setup, roles: ['owner'] },
  '/keluarga/tagihan': { run: keluarga.tagihan, roles: PARENT },
  '/akun': { run: akun, roles: OFFICE },
  '/admin/akun': { run: akun, roles: OFFICE },
};
