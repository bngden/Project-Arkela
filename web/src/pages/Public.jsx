import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { login, publicPost, saveSession } from '../lib/api.jsx';

export const HOME = { super_admin: '/konsol', owner: '/', admin: '/', tutor: '/tentor', parent: '/keluarga', student: '/belajar' };
export const homeOf = (user) => HOME[user?.roles?.[0]] || '/masuk';

// Enam kotak angka seperti desain; nilainya tetap satu string.
function CodeBoxes({ value, onChange, label }) {
  function type(i, e) {
    const typed = e.target.value.replace(/\D/g, '');
    const next = (value.slice(0, i) + typed + value.slice(i + 1)).slice(0, 6);
    onChange(next);
    if (typed) e.target.form.querySelectorAll('.otp input')[Math.min(i + typed.length, 5)].focus();
  }
  return (
    <div className="otp" role="group" aria-label={label}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <input
          key={i}
          inputMode="numeric"
          aria-label={`${label} digit ${i + 1}`}
          value={value[i] || ''}
          onChange={(e) => type(i, e)}
          onKeyDown={(e) => { if (e.key === 'Backspace' && !value[i] && i) e.target.previousSibling.focus(); }}
        />
      ))}
    </div>
  );
}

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
    <form className="form otp-form" onSubmit={submit}>
      <div className="phone-box">
        <label>Nomor WhatsApp<input type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+62 812-xxxx-xxxx" readOnly={sent} /></label>
        {sent && <button type="button" className="link" onClick={() => { setSent(false); setCode(''); }}>Ubah</button>}
      </div>
      <div>
        <h2>Verifikasi Kode OTP</h2>
        <p className="muted">Masukkan 6 digit kode OTP yang dikirim ke WhatsApp Anda.</p>
      </div>
      <CodeBoxes value={code} onChange={setCode} label="OTP" />
      <p className="note warning"><span>Kode berlaku 5 menit · maks. 3 permintaan / 10 menit</span></p>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary block" disabled={busy || (sent && code.length < 6)}>{sent ? 'Verifikasi & Masuk' : 'Kirim Kode OTP'}</button>
    </form>
  );
}

export function PortalLogin() {
  return (
    <div className="phone login-tentor">
      <header className="phone-hero">
        <div className="brand">Arkela<i /></div>
        <h1>Masuk Portal Tentor</h1>
        <p>Kelola jadwal mengajar, check-in GPS, dan laporan 45 detik.</p>
      </header>
      <main className="phone-body">
        <OtpForm />
        <p className="muted device-note"><Icon name="verified_user" />Sesi perangkat aktif selama 30 hari.</p>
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
          <p className="stepper"><b>1. Kredensial</b><span>→</span><b className="now">2. Verifikasi 2FA</b></p>
          <h2>Verifikasi Authenticator</h2>
          <form className="form" onSubmit={submit}>
            <label>Email<input type="email" required value={form.email} onChange={set('email')} /></label>
            <label>Kata Sandi<input type="password" required value={form.password} onChange={set('password')} /></label>
            <p className="field-label">Kode TOTP 6-Digit</p>
            <CodeBoxes value={form.totp_code} onChange={(totp_code) => setForm((f) => ({ ...f, totp_code }))} label="TOTP" />
            {setup && <p className="note warning"><span>Tambahkan kunci ini ke aplikasi authenticator, lalu isi kodenya: <b className="mono">{setup.secret}</b></span></p>}
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn primary block">Verifikasi &amp; Masuk</button>
          </form>
        </div>
      </section>
    </div>
  );
}

const PAGES = [
  ['Publik & masuk', [['/masuk', 'Portal masuk lembaga'], ['/konsol/masuk', 'Masuk Super Admin'], ['/konsol/error', 'Layar error global'], ['/profil', 'Profil publik & pendaftaran'], ['/karir', 'Karir tentor'], ['/setup', 'Wizard setup awal'], ['/tentor/masuk', 'Login OTP tentor']]],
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
