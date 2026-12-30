import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { canUseBackOffice, getSession, login, saveSession, TENANT_SLUG } from '../lib/api.jsx';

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

  if (canUseBackOffice(getSession()?.user)) return <Navigate to="/" replace />;

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const session = await login({ ...form, device_label: 'Web Back-Office' });
      if (!canUseBackOffice(session.user)) {
        setError('Akun ini bukan Owner atau Admin lembaga.');
        return;
      }
      saveSession(session, remember);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.code === 'INVALID_CREDENTIALS' ? 'Email atau kata sandi salah.' : err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <section className="login-brand">
        <div className="wordmark dark">arkela<i /></div>
        <div>
          <p className="eyebrow">{'// PORTAL LEMBAGA'}</p>
          <h1>Satu Sistem untuk Setiap Sesi Belajar</h1>
          <p className="lead">
            Kelola jadwal kelas tatap muka maupun daring, pantau presensi tentor secara real-time, hingga kirim tagihan SPP otomatis dalam
            satu ruang kerja yang rapi.
          </p>
          <img src="/maskot.jpg" alt="Maskot rubah Arkela" width="220" height="220" />
          <ul className="pills">
            <li>Absensi GPS</li>
            <li>Laporan WA Otomatis</li>
            <li>Payroll 1 Klik</li>
          </ul>
        </div>
        <p className="help">Butuh bantuan akses? Hubungi admin cabang Anda.</p>
      </section>

      <section className="login-form">
        <p className="host">{TENANT_SLUG}.arkela.id/masuk</p>
        <div className="card login-card">
          <h2>Masuk ke Portal</h2>
          <p className="sub">Pilih peran Anda untuk melanjutkan ke akun lembaga.</p>
          <div className="tabs" role="tablist">
            {TABS.map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
                {label}
              </button>
            ))}
          </div>

          {tab !== 'staff' ? (
            <p className="notice">Portal {tab === 'tutor' ? 'Tentor' : 'Orang Tua dan Siswa'} belum tersedia di versi web ini.</p>
          ) : (
            <form onSubmit={submit}>
              <label htmlFor="email">Alamat Email</label>
              <input id="email" type="email" autoComplete="username" required value={form.email} onChange={set('email')} />
              <label htmlFor="password">Kata Sandi</label>
              <div className="password">
                <input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" required value={form.password} onChange={set('password')} />
                <button type="button" onClick={() => setShow(!show)}>{show ? 'Sembunyikan' : 'Lihat'}</button>
              </div>
              <label className="check">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                Ingat perangkat ini (7 hari)
              </label>
              {error && <p className="error" role="alert">{error}</p>}
              <button className="btn primary" disabled={busy}>{busy ? 'Memproses…' : 'Masuk ke Dashboard'}</button>
            </form>
          )}
        </div>
        <p className="help">Kebijakan Privasi &amp; UU PDP</p>
      </section>
    </main>
  );
}
