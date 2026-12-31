import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { Link } from 'react-router-dom';
import { canUseBackOffice, getSession, login, saveSession, TENANT_SLUG } from '../lib/api.jsx';
import { OtpForm } from './Public.jsx';

// Belum ada endpoint publik untuk nama lembaga; isi lewat variabel lingkungan.
const TENANT_NAME = import.meta.env.VITE_TENANT_NAME || 'Bimbel Demo Arkela';

const TABS = [
  ['staff', 'Owner / Admin'],
  ['tutor', 'Tentor (OTP WA)'],
  ['family', 'Orang Tua / Siswa'],
];

export default function Login() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('staff');
  const [form, setForm] = useState({ email: '', password: '' });
  const [remember, setRemember] = useState(true);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const familyDemo = import.meta.env.DEV && TENANT_SLUG === 'demo' && tab === 'family';

  if (canUseBackOffice(getSession()?.user)) return <Navigate to="/" replace />;

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const session = await login({ ...form, device_label: familyDemo ? 'Web Keluarga' : 'Web Back-Office' });
      if (familyDemo ? !session.user.roles.includes('parent') : !canUseBackOffice(session.user)) {
        setError(familyDemo ? 'Gunakan akun orang tua.' : 'Akun ini bukan Owner atau Admin lembaga.');
        return;
      }
      saveSession(session, remember);
      navigate(familyDemo ? '/keluarga/tagihan' : '/', { replace: true });
    } catch (err) {
      setError(err.code === 'INVALID_CREDENTIALS' ? 'Email atau kata sandi salah.' : err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <aside className="login-brand">
        <span className="pixels top" aria-hidden="true"><i /><i /></span>
        <span className="pixels bottom" aria-hidden="true"><i /><i /></span>
        <div className="tenant">
          <span className="tenant-mark">{TENANT_NAME.split(' ').slice(0, 2).map((w) => w[0]).join('')}</span>
          <div>
            <b>{TENANT_NAME}</b>
            <span>Didukung oleh <img src="/logo.png" alt="arkela" /></span>
          </div>
        </div>
        <div className="hero">
          <p className="eyebrow"><i /><i />{'// PORTAL LEMBAGA'}</p>
          <h1>Satu Sistem untuk Setiap Sesi Belajar</h1>
          <p className="lead">
            Kelola jadwal kelas tatap muka maupun daring, pantau presensi tentor secara real-time, hingga kirim tagihan SPP otomatis dalam
            satu ruang kerja yang rapi.
          </p>
          <img className="mascot" src="/maskot.jpg" alt="Maskot rubah Arkela" />
          <ul className="pills">
            <li>Absensi GPS</li>
            <li>Laporan WA Otomatis</li>
            <li>Payroll 1 Klik</li>
          </ul>
        </div>
        <div className="login-foot">
          <span>Butuh bantuan akses, Kak? Hubungi admin cabang Anda.</span>
          <span className="mono">arkela.id</span>
        </div>
      </aside>

      <section className="login-form">
        <p className="host">{TENANT_SLUG}.arkela.id/masuk</p>
        <div className="card login-card">
          <h2>Masuk ke Portal</h2>
          <p className="sub">Pilih peran Anda untuk melanjutkan ke akun lembaga.</p>
          <div className="tabs" role="tablist">
            {TABS.map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => {
                setTab(key);
                setForm({ email: '', password: '' });
                setError('');
                setShow(false);
              }}>
                {label}
              </button>
            ))}
          </div>

          {tab === 'tutor' && <OtpForm />}
          {tab === 'family' && !familyDemo && (
            <p className="notice">
              Orang tua masuk lewat tautan ajaib yang dikirim admin ke WhatsApp. <Link to="/keluarga/masuk">Buka portal keluarga</Link> atau{' '}
              <Link to="/belajar/masuk">akun siswa</Link>.
            </p>
          )}
          {familyDemo && <p className="notice">Demo lokal · Masuk dengan akun orang tua untuk melihat tagihan dan kuitansi.</p>}
          {(tab === 'staff' || familyDemo) && (
            <form onSubmit={submit}>
              <label htmlFor="email">Alamat Email</label>
              <div className="field">
                <Icon name="mail" />
                <input id="email" type="email" autoComplete="username" placeholder="nama@lembaga.id" required value={form.email} onChange={set('email')} />
              </div>
              <div className="label-row">
                <label htmlFor="password">Kata Sandi</label>
              </div>
              <div className="field">
                <Icon name="lock" />
                <input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="Masukkan kata sandi" required value={form.password} onChange={set('password')} />
                <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}>
                  <Icon name={show ? 'visibility_off' : 'visibility'} />
                </button>
              </div>
              <label className="check">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                Ingat perangkat ini
              </label>
              {error && <p className="error" role="alert">{error}</p>}
              <button className="btn primary" disabled={busy}>{busy ? 'Memproses…' : familyDemo ? 'Lihat Tagihan Keluarga' : 'Masuk ke Dashboard'}</button>
            </form>
          )}
        </div>
        <nav className="public-links" aria-label="Halaman publik">
          <Link className="link" to="/profil">Profil &amp; Pendaftaran</Link>
          <Link className="link" to="/karir">Karir Tentor</Link>
        </nav>
      </section>
    </div>
  );
}
