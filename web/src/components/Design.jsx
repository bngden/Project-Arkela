import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import FormDialog from './FormDialog.jsx';
import { DESIGN, targetOf } from '../screens/design.jsx';
import { api, getSession, logout } from '../lib/api.jsx';
import { hasRole, toast } from '../lib/ui.jsx';
import { WIRED } from '../wire/index.jsx';

// Menampilkan halaman desain Stitch apa adanya; layar di WIRED diisi data server.
export default function Design({ route, onLive }) {
  const navigate = useNavigate();
  const frame = useRef(null);
  const [form, setForm] = useState(null);
  const [version, setVersion] = useState(0);
  const [status, setStatus] = useState('');
  // Layar tanpa daftar peran bersifat publik.
  const wired = WIRED[route] && (!WIRED[route].roles || hasRole(...WIRED[route].roles)) ? WIRED[route] : null;

  async function onLoad() {
    if (!wired) return;
    const doc = frame.current.contentDocument;
    try {
      // Pemilih cabang di kepala layar Admin berisi cabang contoh; saringan cabang ada di tiap layar.
      const switcher = doc.querySelector('#branch-switcher');
      if (switcher) {
        switcher.setAttribute('data-wired', '');
        switcher.replaceChildren(new Option('Semua Cabang Saya', ''));
      }
      const today = [...doc.querySelectorAll('header span')].find((el) => /^\s*\w{3}, \d+ \w{3} \d{4}\s*$/.test(el.textContent));
      if (today) today.textContent = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date());
      await wired.run(doc, { api, navigate, form: setForm, toast, reload: () => setVersion((v) => v + 1) });
      setStatus('ready');
    } catch (err) {
      setStatus(err.message);
    }
  }

  useEffect(() => {
    async function onMessage(event) {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow || !event.data?.arkela) return;
      const { label, icon, handled } = event.data;
      if (icon === 'logout' || /^(logout|keluar( dari akun)?)$/i.test(label)) {
        if (getSession()) await logout();
        navigate('/layar');
        return;
      }
      const target = targetOf(route, event.data);
      if (target !== null && target !== route) navigate(target);
      else if (target === null && !handled) toast();
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [route, navigate]);

  // Data contoh desain disembunyikan sampai data server terpasang.
  const hidden = wired && status !== 'ready';
  return (
    <>
      <iframe ref={frame} key={`${route}:${version}`} className="design" style={{ opacity: hidden ? 0 : 1 }} title="Layar Arkela" src={`/desain/${DESIGN[route]}.html`} onLoad={onLoad} />
      {hidden && <p className="design-status" role="status">{status || 'Memuat data…'}</p>}
      {!wired && <p className="sample-tag">Data contoh</p>}
      {!wired && onLive && <button className="live-switch" onClick={onLive}>Lihat data asli</button>}
      {form && <FormDialog spec={form} onClose={() => setForm(null)} />}
    </>
  );
}
