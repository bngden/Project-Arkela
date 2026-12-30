import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Blocks, { Btn } from '../components/Blocks.jsx';
import Icon from '../components/Icon.jsx';
import { login, publicPost, saveSession } from '../lib/api.jsx';
import { DemoBar, toast } from '../lib/ui.jsx';

export const HOME = { super_admin: '/konsol', owner: '/', admin: '/', tutor: '/tentor', parent: '/keluarga', student: '/belajar' };
export const homeOf = (user) => HOME[user?.roles?.[0]] || '/masuk';

// Login tentor lewat OTP WhatsApp (endpoint asli).
export function OtpForm() {
  const navigate = useNavigate();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (!sent) {
        await publicPost('/api/v1/auth/otp/request', { phone });
        setSent(true);
      } else {
        const session = await publicPost('/api/v1/auth/otp/verify', { phone, code, device_label: 'Web Tentor' });
        saveSession(session, true);
        navigate(homeOf(session.user), { replace: true });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      <label>Nomor WhatsApp Terdaftar<input type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0812-xxxx-xxxx" disabled={sent} /></label>
      {sent && <label>Kode OTP 6 digit<input inputMode="numeric" required pattern="\d{6}" maxLength="6" value={code} onChange={(e) => setCode(e.target.value)} /></label>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary block" disabled={busy}>{sent ? 'Verifikasi & Masuk' : 'Kirim Kode OTP'}</button>
      {sent && <button type="button" className="link" onClick={() => setSent(false)}>Ubah nomor</button>}
      <p className="muted">Maks. 3 permintaan / 10 menit melalui WhatsApp resmi Arkela.</p>
    </form>
  );
}

export function PortalLogin({ app }) {
  const title = { tentor: 'Masuk Portal Tentor', keluarga: 'Masuk Portal Keluarga', belajar: 'Masuk akun siswa' }[app];
  const sub = {
    tentor: 'Kelola jadwal mengajar, check-in GPS, dan laporan 45 detik.',
    keluarga: 'Pantau jadwal les, laporan perkembangan anak, dan tagihan dalam satu aplikasi.',
    belajar: 'Gunakan username dan PIN 6 digit dari orang tua atau bimbel.',
  }[app];
  return (
    <div className={`phone ${app}`}>
      <header className="phone-hero">
        <div className="brand">Arkela<i /></div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </header>
      <main className="phone-body">
        {app === 'tentor' && <OtpForm />}
        {app === 'keluarga' && (
          <>
            <p className="note info"><Icon name="link" /><span>Orang tua masuk lewat tautan ajaib (magic link) yang dikirim admin ke WhatsApp.</span></p>
            <Blocks items={[{ t: 'text', muted: true, text: 'Verifikasi kode OTP keluarga (pratinjau desain):' }, { t: 'otp' }, { t: 'buttons', block: true, items: ['*Verifikasi & Masuk'] }]} />
          </>
        )}
        {app === 'belajar' && <Blocks items={[{ t: 'form', fields: [['Username', '']] }, { t: 'label', text: 'PIN 6 digit' }, { t: 'otp' }, { t: 'buttons', block: true, items: ['*Masuk'] }, { t: 'text', muted: true, text: 'Login siswa belum tersedia di server. Siswa di bawah 13 tahun hanya dapat diaktifkan oleh orang tua.' }]} />}
        <Link className="link" to={`/${app}`}>Lihat pratinjau aplikasi →</Link>
      </main>
    </div>
  );
}

export function MagicLink() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get('token');
  const [error, setError] = useState(token ? '' : 'Tautan tidak lengkap.');
  async function consume() {
    try {
      const session = await publicPost('/api/v1/auth/magic-link/consume', { token });
      saveSession(session, true);
      navigate(homeOf(session.user), { replace: true });
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <div className="center-page">
      <div className="card stack">
        <h2>Masuk dengan tautan</h2>
        {error ? <p className="error" role="alert">{error}</p> : <button className="btn primary block" onClick={consume}>Masuk sekarang</button>}
      </div>
    </div>
  );
}

export function PlatformLogin() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '', totp_code: '' });
  const [error, setError] = useState('');
  const [setup, setSetup] = useState(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError('');
    const body = { email: form.email, password: form.password, ...(form.totp_code && { totp_code: form.totp_code }) };
    try {
      const session = await login(body, true);
      if (!session.user.roles.includes('super_admin')) return setError('Akun ini bukan Super Admin.');
      saveSession(session, false);
      navigate('/konsol', { replace: true });
    } catch (err) {
      setSetup(err.details?.totp_setup || null);
      setError(err.message);
    }
  }

  return (
    <div className="console-login">
      <section>
        <p className="eyebrow">{'// KEAMANAN KONSOL'}</p>
        <div className="card stack">
          <div className="wordmark"><img src="/logo.png" alt="arkela" /><span className="console-tag">PLATFORM CONSOLE</span></div>
          <h2>Verifikasi Authenticator</h2>
          <form className="form" onSubmit={submit}>
            <label>Email<input type="email" required value={form.email} onChange={set('email')} /></label>
            <label>Kata Sandi<input type="password" required value={form.password} onChange={set('password')} /></label>
            <label>Kode TOTP 6 digit<input inputMode="numeric" pattern="\d{6}" maxLength="6" value={form.totp_code} onChange={set('totp_code')} /></label>
            {setup && <p className="note warning"><span>Tambahkan kunci ini ke aplikasi authenticator, lalu isi kodenya: <b className="mono">{setup.secret}</b></span></p>}
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn primary block">Verifikasi &amp; Masuk</button>
          </form>
        </div>
      </section>
      <section className="light">
        <p className="eyebrow">{'// STATUS SISTEM & BATAS PAKET'}</p>
        <h1>Pratinjau Layar Error Global</h1>
        <Blocks items={[
          { t: 'card', title: 'Akun Lembaga Ditangguhkan', badge: '#403 TENANT_SUSPENDED', blocks: [{ t: 'text', text: 'Langganan lembaga melewati masa tenggang. Selesaikan pembayaran agar operasional kelas kembali aktif.' }, { t: 'buttons', items: ['*Hubungi Tim Arkela', 'Lihat Tagihan'] }] },
          { t: 'card', title: 'Layanan Sedang Sibuk', badge: '#503 SERVICE_UNAVAILABLE|warning', blocks: [{ t: 'text', text: 'Beberapa layanan sedang pulih otomatis. Data Anda tetap aman.' }, { t: 'buttons', items: ['Muat Ulang'] }] },
          { t: 'card', title: 'Batas Paket Tercapai', badge: '#409 PLAN_LIMIT_REACHED', blocks: [{ t: 'progress', label: 'Cabang: 1/1 Paket Starter', value: '100%', pct: 100, tone: 'warning' }, { t: 'buttons', items: ['~Upgrade ke Paket Reguler'] }] },
        ]} />
      </section>
    </div>
  );
}

export function Profile({ careers }) {
  return (
    <div className="site">
      <header className="site-nav">
        <div><span className="tenant-mark">BC</span><b>Bimbel Cendekia Privat<small>cendekia.arkela.id</small></b></div>
        <nav>
          <Link to="/profil">Program</Link>
          <Link to="/karir">Karir Tentor</Link>
          <Link to="/masuk">Masuk</Link>
          <Btn label="~Jadwalkan Trial" />
        </nav>
      </header>
      <div className="site-body">
        <DemoBar live={false} />
        {careers ? (
          <Blocks items={[
            { t: 'title', text: 'Bergabung Sebagai Tentor', sub: 'Lowongan mengajar terbuka, jadwal fleksibel, laporan 45 detik, dan slip gaji transparan.' },
            { t: 'split', ratio: 'minmax(0,1.3fr) minmax(0,1fr)', main: [{ t: 'chips', items: ['Semua', 'Home Visit', 'Di Cabang', 'Online'] }, { t: 'list', items: [['SMA Kelas 10 · Matematika, Fisika', 'C-2051 · Home Visit · Kec. Depok · 90 menit · Rp50.000/sesi + transport', null, 'Lamar via Akun Tentor'], ['SMP Kelas 8 · Matematika, IPA', 'C-2054 · Home Visit · Kec. Cilandak · 90 menit · Rp45.000/sesi', null, 'Lamar via Akun Tentor'], ['Persiapan UTBK-SNBT · TPS', 'C-2058 · Di Cabang · 120 menit · Rp75.000/sesi', null, 'Lamar via Akun Tentor'], ['SD Kelas 5 · Bahasa Inggris, Matematika', 'C-2062 · Online · 60 menit · Rp40.000/sesi', null, 'Lamar via Akun Tentor']] }],
              side: [{ t: 'card', title: 'Daftar Calon Tentor', accent: true, blocks: [{ t: 'form', cols: 2, submit: '*Kirim Lamaran Tentor', fields: [['Nama Lengkap (sesuai KTP)', '', 'wide'], ['Nomor WhatsApp', ''], ['Email Aktif', ''], ['Domisili', '', 'wide'], ['Ketersediaan Mengajar', '', 'area']] }] }] },
          ]} />
        ) : (
          <Blocks items={[
            { t: 'title', text: 'Bimbingan Privat & Home Visit yang Terpantau Setiap Sesi', sub: 'Tentor terverifikasi, presensi GPS, dan laporan perkembangan langsung ke WhatsApp orang tua.' },
            { t: 'stats', items: [['Tentor Terverifikasi', '48', null, 'primary', 'school'], ['Sesi Selesai', '1.420+', null, 'success', 'task_alt'], ['Kepuasan Orang Tua', '4,9/5', null, 'warning', 'star']] },
            { t: 'label', text: 'Paket Belajar Tersedia' },
            { t: 'grid', items: [['Paket Reguler 8 Sesi', 'Rp1.200.000'], ['Paket Intensif 12 Sesi', 'Rp1.800.000'], ['Fokus UTBK-SNBT 16 Sesi', 'Rp2.640.000']].map(([name, price], i) => ({ t: 'card', title: name, accent: i === 1, blocks: [{ t: 'big', value: price, sub: 'per bulan' }, { t: 'buttons', block: true, items: [i === 1 ? '~Pilih Program' : '*Pilih Program'] }] })) },
            { t: 'card', title: 'Cabang Tatap Muka & Jangkauan Home Visit', blocks: [{ t: 'grid', cols: 2, items: [{ t: 'map', label: 'Cabang Kemang, Jakarta Selatan' }, { t: 'map', label: 'Cabang Margonda, Depok' }] }] },
            { t: 'card', title: 'Formulir Pendaftaran & Booking Trial', accent: true, blocks: [{ t: 'form', cols: 2, submit: '~Kirim Pendaftaran', fields: [['Nama Orang Tua / Wali', ''], ['Nomor WhatsApp', ''], ['Nama Siswa', ''], ['Jenjang Sekolah', 'SMP Kelas 7–9', 'select', ['SD', 'SMP Kelas 7–9', 'SMA Kelas 10–12']], ['Mata Pelajaran', ''], ['Alamat / Titik Home Visit', '', 'wide']] }, { t: 'note', text: 'Formulir memakai CAPTCHA di server; pengiriman dari pratinjau ini belum diaktifkan.' }] },
          ]} />
        )}
      </div>
    </div>
  );
}

export function Wizard() {
  return (
    <div className="site wizard">
      <header className="site-nav"><div><img src="/logo.png" alt="arkela" height="22" /><span>Setup Awal</span></div><nav><Link to="/">Simpan &amp; Lanjutkan Nanti</Link></nav></header>
      <div className="site-body">
        <DemoBar live={false} />
        <Blocks items={[
          { t: 'steps', active: 1, items: ['Profil & Merek', 'Cabang & Ruangan', 'Kebijakan Operasional', 'Impor Data Awal', 'Publikasi Web'] },
          { t: 'card', title: 'Atur Cabang Utama & Daftar Ruangan', sub: 'Titik koordinat cabang dipakai untuk presensi GPS tentor.', blocks: [
            { t: 'split', ratio: 'minmax(0,1.3fr) minmax(0,1fr)', main: [{ t: 'form', cols: 2, fields: [['Nama Cabang Utama', 'Cabang Utama Kemang'], ['Kode Cabang', 'JKT-01'], ['Alamat Lengkap', 'Jl. Kemang Raya No. 45, Jakarta Selatan', 'wide']] }, { t: 'kv', rows: [['Senin – Jumat', '09.00 – 21.00'], ['Sabtu', '09.00 – 17.00'], ['Minggu', 'Tutup']] }], side: [{ t: 'map', label: 'Radius geofence: 100 m' }] },
            { t: 'table', title: 'Daftar Ruangan Belajar', link: 'Tambah Ruangan', cols: ['Nama Ruangan', 'Kapasitas', 'Fasilitas', 'Aksi'], rows: [['Ruang Einstein', '6 siswa', 'AC · Proyektor · Papan Kaca', '>Hapus'], ['Ruang Newton', '4 siswa', 'AC · Papan Tulis', '>Hapus']] }] },
          { t: 'progress', label: 'Progres Setup', value: '40%', pct: 40, tone: 'warning' },
          { t: 'buttons', items: ['Kembali', '~Simpan & Lanjut ke Kebijakan'] },
        ]} />
        <button className="link" onClick={() => toast('Wizard ini pratinjau desain.')}>Butuh bantuan setup?</button>
      </div>
    </div>
  );
}

const PAGES = [
  ['Publik & masuk', [['/masuk', 'Portal masuk lembaga'], ['/konsol/masuk', 'Masuk Super Admin & layar error'], ['/profil', 'Profil publik & pendaftaran'], ['/karir', 'Karir tentor'], ['/setup', 'Wizard setup awal'], ['/tentor/masuk', 'Login OTP tentor'], ['/keluarga/masuk', 'Login keluarga'], ['/belajar/masuk', 'Login siswa']]],
];

export function Index({ groups }) {
  return (
    <div className="site">
      <div className="site-body">
        <h1>Daftar semua layar</h1>
        {[...PAGES, ...groups].map(([title, links]) => (
          <section className="card stack" key={title}>
            <h2>{title}</h2>
            <div className="index-links">{links.map(([to, label]) => <Link key={to} to={to}>{label}<small>{to}</small></Link>)}</div>
          </section>
        ))}
      </div>
    </div>
  );
}
