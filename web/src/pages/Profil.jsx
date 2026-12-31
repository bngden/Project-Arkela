import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, publicPost } from '../lib/api.jsx';
import { captcha, published } from '../wire/public-site.mjs';
import { toast } from '../lib/ui.jsx';

const MODE = { home_visit: 'Di rumah', branch: 'Di cabang', online: 'Online' };
const MODE_NOTE = {
  home_visit: 'Tentor datang ke rumah pada jadwal yang disepakati.',
  branch: 'Belajar di cabang, di ruangan yang sudah disediakan.',
  online: 'Belajar lewat video, dari mana saja.',
};
const LEVELS = ['SD', 'SMP', 'SMA / SMK', 'UTBK / kuliah'];
const rupiah = (n) => `Rp${Number(n || 0).toLocaleString('id-ID')}`;
const phoneFmt = (p) => (/^62\d{9,13}$/.test(p || '') ? `+62 ${p.slice(2, 5)}-${p.slice(5, 9)}-${p.slice(9)}` : p);
const waLink = (phone, text) => (/^62\d{8,13}$/.test(phone || '') ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}` : null);

export default function Profil() {
  const [state, setState] = useState({ loading: true });
  const [mode, setMode] = useState('all');
  const [chosen, setChosen] = useState('');
  const [sending, setSending] = useState(false);
  const formRef = useRef(null);
  const challenge = useRef(null);

  useEffect(() => {
    let alive = true;
    Promise.all([api('/public/v1/site'), api('/public/v1/packages')])
      .then(([site, pk]) => alive && setState({ site, packages: pk.data || [] }))
      .catch((err) => alive && setState({ error: err.message }));
    return () => { alive = false; };
  }, []);

  const { site, packages = [] } = state;
  const contact = [phoneFmt(site?.contact_phone), site?.contact_email].filter(Boolean).join(' / ');

  useEffect(() => {
    if (!site || site.maintenance || challenge.current !== null || !formRef.current) return;
    challenge.current = captcha(document, formRef.current, import.meta.env.VITE_TURNSTILE_SITE_KEY, contact ? ` Hubungi ${contact}.` : '') || false;
  }, [site, contact]);

  useEffect(() => {
    if (site?.name) document.title = `${site.name} · Les privat`;
    if (site?.brand_color && /^#[0-9a-f]{6}$/i.test(site.brand_color)) document.documentElement.style.setProperty('--pf-brand', site.brand_color);
  }, [site]);

  const modes = useMemo(() => [...new Set(packages.map((p) => p.mode))].filter((m) => MODE[m]), [packages]);
  const shown = packages.filter((p) => mode === 'all' || p.mode === mode);
  const branches = site ? published(site, 'cabang') : [];
  const quotes = site ? published(site, 'testimoni') : [];

  if (state.loading) return <main className="pf"><p className="pf-state" role="status">Memuat halaman…</p></main>;
  if (state.error) return <main className="pf"><p className="pf-state" role="alert">{state.error}</p></main>;
  if (site.maintenance) return <main className="pf"><p className="pf-state" role="alert">{site.message || 'Situs sedang dalam pemeliharaan.'}</p></main>;

  const city = site.city || '';
  const wa = waLink(site.contact_phone, `Halo ${site.name}, saya ingin bertanya soal les privat.`);

  function pick(p) {
    setChosen(p.name);
    document.getElementById('daftar')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    setTimeout(() => document.getElementById('pf-parent')?.focus({ preventScroll: true }), 400);
  }

  async function submit(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const digits = String(f.get('wa') || '').replace(/\D/g, '').replace(/^(62|0)/, '');
    if (!String(f.get('parent') || '').trim() || digits.length < 8) return toast('Isi nama orang tua dan nomor WhatsApp.');
    if (!challenge.current?.ready()) return toast('Selesaikan verifikasi keamanan dulu.');
    setSending(true);
    try {
      await publicPost('/public/v1/leads', {
        parent_name: String(f.get('parent')).trim(),
        phone: `62${digits}`,
        student_name: String(f.get('student') || '').trim() || null,
        level_text: f.get('level'),
        subjects_text: String(f.get('subjects') || '').trim() || null,
        notes: `${chosen ? `Paket: ${chosen}. ` : ''}Tempat: ${f.get('mode')}. Tentor: ${f.get('gender')}.${String(f.get('address') || '').trim() ? ` Alamat: ${String(f.get('address')).trim()}` : ''}`,
        captcha_token: challenge.current.take(),
      });
      toast('Pendaftaran terkirim. Admin akan menghubungi lewat WhatsApp.');
      formRef.current.reset();
      setChosen('');
    } catch (err) {
      toast(err.message);
    } finally {
      setSending(false);
      challenge.current?.reset();
    }
    return undefined;
  }

  return (
    <div className="pf">
      <a className="pf-skip" href="#utama">Lewati ke isi halaman</a>
      <header className="pf-nav">
        <div className="pf-wrap pf-nav-in">
          <a className="pf-brand" href="#atas">{site.name}</a>
          <nav aria-label="Menu utama" className="pf-links">
            <a href="#paket">Paket</a>
            <a href="#cara">Cara belajar</a>
            <a href="#daftar">Daftar</a>
            <Link to="/karir">Karir tentor</Link>
          </nav>
          <Link className="pf-btn pf-btn-line" to="/masuk">Masuk</Link>
        </div>
      </header>

      <main id="utama">
        <section className="pf-hero" id="atas">
          <div className="pf-wrap pf-hero-in">
            <div className="pf-hero-text">
              <h1>Les privat{city ? ` di ${city}` : ''}, tentor datang atau belajar online</h1>
              <p className="pf-lead">{site.about || site.tagline || 'Tentor dicocokkan dengan jenjang dan kebutuhan siswa, lalu jadwalnya diatur bersama admin.'}</p>
              <div className="pf-actions">
                <a className="pf-btn pf-btn-solid" href="#paket">Lihat paket</a>
                <a className="pf-btn pf-btn-line" href="#daftar">Daftar les</a>
              </div>
              {wa && <p className="pf-aside">Lebih suka bertanya dulu? <a href={wa} target="_blank" rel="noopener noreferrer">Chat WhatsApp</a></p>}
            </div>
            <figure className="pf-hero-img">
              <img src="/foto/hero.webp" width="1200" height="801" alt="Tentor dan siswa menulis bersama di satu meja belajar" fetchPriority="high" />
            </figure>
          </div>
        </section>

        <section className="pf-sec" id="cara" aria-labelledby="h-cara">
          <div className="pf-wrap pf-split">
            <figure className="pf-photo">
              <img src="/foto/rumah.webp" width="900" height="600" alt="Anak tersenyum mengangkat tangan saat belajar di meja dengan tentor" loading="lazy" />
            </figure>
            <div>
              <h2 id="h-cara">Dari daftar sampai sesi pertama</h2>
              <ol className="pf-steps">
                <li><b>Isi formulir pendaftaran.</b> Pilih paket jika sudah tahu, atau lewati dan ceritakan kebutuhan siswa.</li>
                <li><b>Admin menghubungi lewat WhatsApp.</b> Anda dan admin menyepakati tentor, hari, dan tempat belajar.</li>
                <li><b>Sesi berjalan.</b> Tentor check-in di lokasi dan mengisi laporan setelah sesi selesai.</li>
              </ol>
            </div>
          </div>
        </section>

        <section className="pf-sec pf-alt" id="paket" aria-labelledby="h-paket">
          <div className="pf-wrap">
            <div className="pf-head">
              <h2 id="h-paket">Paket les</h2>
              {modes.length > 1 && (
                <div className="pf-filter" role="group" aria-label="Filter tempat belajar">
                  {[['all', 'Semua'], ...modes.map((m) => [m, MODE[m]])].map(([key, label]) => (
                    <button key={key} type="button" aria-pressed={mode === key} onClick={() => setMode(key)}>{label}</button>
                  ))}
                </div>
              )}
            </div>
            {!packages.length && <p className="pf-empty">Paket belum dipublikasikan. {wa ? <>Tanyakan langsung lewat <a href={wa} target="_blank" rel="noopener noreferrer">WhatsApp</a>.</> : 'Silakan isi formulir dan admin akan menghubungi Anda.'}</p>}
            <ul className="pf-pk">
              {shown.map((p) => {
                const total = p.price_per_session * p.quota_sessions + (p.registration_fee || 0);
                return (
                  <li key={p.id} className="pf-row">
                    <div className="pf-row-main">
                      <h3>{p.name}</h3>
                      <p>{MODE[p.mode] || p.mode} · {p.class_type === 'private' ? 'Privat, 1 siswa' : `Kelompok, maksimal ${p.max_students} siswa`}{p.subjects?.length ? ` · ${p.subjects.join(', ')}` : ''}</p>
                      {MODE_NOTE[p.mode] && <p className="pf-muted">{MODE_NOTE[p.mode]}</p>}
                    </div>
                    <dl className="pf-facts">
                      <div><dt>Sesi</dt><dd>{p.quota_sessions}× {p.session_duration_min} menit</dd></div>
                      <div><dt>Per sesi</dt><dd>{rupiah(p.price_per_session)}</dd></div>
                      <div><dt>Total</dt><dd className="pf-total">{rupiah(total)}</dd></div>
                    </dl>
                    <button type="button" className="pf-btn pf-btn-solid" onClick={() => pick(p)} aria-label={`Pilih paket ${p.name}`}>Pilih paket</button>
                  </li>
                );
              })}
            </ul>
            {p0(packages) && <p className="pf-muted pf-note">Biaya pendaftaran, jika ada, sudah dihitung dalam total.</p>}
          </div>
        </section>

        {(branches.length > 0 || quotes.length > 0) && (
          <section className="pf-sec" aria-label="Informasi lembaga">
            <div className="pf-wrap pf-two">
              {branches.length > 0 && (
                <div id="cabang">
                  <h2>Cabang</h2>
                  <ul className="pf-plain">{branches.map((b) => <li key={b.title}><b>{b.title}</b><br />{b.body}</li>)}</ul>
                </div>
              )}
              {quotes.length > 0 && (
                <div id="testimoni">
                  <h2>Kata orang tua</h2>
                  <ul className="pf-plain">{quotes.map((q) => <li key={q.title}><b>{q.title}</b><br />{q.body}</li>)}</ul>
                </div>
              )}
            </div>
          </section>
        )}

        <section className="pf-sec" id="daftar" aria-labelledby="h-daftar">
          <div className="pf-wrap pf-split pf-split-form">
            <div>
              <h2 id="h-daftar">Daftar les</h2>
              <p className="pf-muted pf-formlead">Kolom bertanda * wajib diisi. Data hanya dipakai admin untuk menghubungi Anda.</p>
              <form ref={formRef} onSubmit={submit} className="pf-form">
                {!import.meta.env.VITE_TURNSTILE_SITE_KEY && (
                  <p className="pf-closed" role="status">Pendaftaran online belum aktif.{wa ? <> Hubungi kami lewat <a href={wa} target="_blank" rel="noopener noreferrer">WhatsApp</a>.</> : contact ? ` Hubungi ${contact}.` : ''}</p>
                )}
                {chosen && (
                  <p className="pf-chosen" role="status">Paket: <b>{chosen}</b> <button type="button" className="pf-link" onClick={() => setChosen('')}>Ganti</button></p>
                )}
                <div className="pf-grid">
                  <label>Nama orang tua *<input id="pf-parent" name="parent" type="text" autoComplete="name" required /></label>
                  <label>Nomor WhatsApp *<input name="wa" type="tel" inputMode="tel" autoComplete="tel" placeholder="0812…" required /></label>
                  <label>Nama siswa<input name="student" type="text" /></label>
                  <label>Jenjang<select name="level" defaultValue="SD">{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></label>
                  <label>Tempat belajar<select name="mode" defaultValue="Di rumah">{['Di rumah', 'Di cabang', 'Online'].map((m) => <option key={m}>{m}</option>)}</select></label>
                  <label>Tentor<select name="gender" defaultValue="Bebas">{['Bebas', 'Perempuan', 'Laki-laki'].map((m) => <option key={m}>{m}</option>)}</select></label>
                </div>
                <label>Mata pelajaran<input name="subjects" type="text" placeholder="Matematika, IPA" /></label>
                <label>Alamat belajar (untuk les di rumah)<input name="address" type="text" autoComplete="street-address" /></label>
                <div id="captcha" className={`pf-captcha${import.meta.env.VITE_TURNSTILE_SITE_KEY ? '' : ' pf-captcha-off'}`} />
                <button type="submit" className="pf-btn pf-btn-solid pf-submit" disabled={sending}>{sending ? 'Mengirim…' : 'Kirim pendaftaran'}</button>
              </form>
            </div>
            <figure className="pf-photo pf-photo-tall">
              <img src="/foto/daftar.webp" width="800" height="1200" alt="Tentor mendampingi siswa yang sedang menulis" loading="lazy" />
            </figure>
          </div>
        </section>
      </main>

      <footer className="pf-foot">
        <div className="pf-wrap pf-foot-in">
          <div>
            <b>{site.name}</b>
            {city && <p>{city}</p>}
            {contact && <p className="pf-num">{wa ? <a href={wa} target="_blank" rel="noopener noreferrer">{contact}</a> : contact}</p>}
          </div>
          <div>
            <Link to="/karir">Karir tentor</Link>
            <p className="pf-muted">Foto ilustrasi dari Pexels. Didukung oleh Arkela.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

const p0 = (list) => list.some((p) => p.registration_fee > 0);
