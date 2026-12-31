import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import FormDialog from './FormDialog.jsx';
import Notifications, { paintBell, unreadNotifications } from './Notifications.jsx';
import { DESIGN, targetOf } from '../screens/design.jsx';
import { api, getSession, logout } from '../lib/api.jsx';
import { hasRole, toast } from '../lib/ui.jsx';
import { WIRED } from '../wire/index.jsx';
import { bind, byText, setText } from '../wire/dom.jsx';

// Sidebar setinggi layar: hanya daftar menu yang digulir, nama akun dan Logout tetap di bawah.
const SIDEBAR_CSS = `
aside[data-sidebar] { position: sticky; top: 0; align-self: flex-start; height: 100vh !important; min-height: 0 !important; overflow: hidden !important; }
aside[data-sidebar] > div:first-child { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; }
aside[data-sidebar] > div:first-child > * { flex: none; }
aside[data-sidebar] > div:first-child > nav { flex: 1 1 auto; min-height: 0; overflow-y: auto; scrollbar-width: none; }
aside[data-sidebar] > div:first-child > nav > * { flex-shrink: 0; }
aside[data-sidebar] > div:not(:first-child) { flex: none; }
`;

function pinSidebar(doc) {
  const sidebar = [...doc.querySelectorAll('aside')].find((el) => el.querySelector(':scope > div:first-child > nav'));
  if (!sidebar) return;
  sidebar.setAttribute('data-sidebar', '');
  doc.head.append(Object.assign(doc.createElement('style'), { textContent: SIDEBAR_CSS }));
}

function showPlatformAccount(menu, user) {
  // Angka pada desain statis bukan jumlah tiket dari server.
  const tickets = byText(menu, 'a', 'Tiket Dukungan');
  tickets?.querySelector(':scope > span.tabular-nums')?.remove();

  const account = menu.closest('aside')?.querySelector(':scope > div:last-child > div:first-child');
  if (!account) return;
  const name = user?.roles?.includes('super_admin') && user.full_name?.trim();
  const initials = name ? name.split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase() : 'SA';
  const [avatar, details] = account.children;
  setText(avatar, initials);
  setText(details?.firstElementChild, name || 'Konsol Platform');
  setText(details?.lastElementChild, name ? 'Super Admin' : 'Pratinjau');
}

// Ganti nama contoh di sidebar dan kepala layar dengan akun yang sedang masuk.
function showAccount(doc, user) {
  const menu = doc.querySelector('nav[aria-label="Menu Konsol Platform"]');
  if (menu) return showPlatformAccount(menu, user);
  if (!user?.full_name) return;
  const initials = user.full_name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  for (const el of doc.querySelectorAll('aside *, header *')) {
    if (el.children.length) continue;
    const text = el.textContent.trim();
    if (/^(Dina Wulandari|Budi Hartono|Rina Nirmala)$/.test(text)) el.textContent = user.full_name;
    else if (/^(DW|BH|RN)$/.test(text)) el.textContent = initials;
    else if (text === 'Admin / Manajer' && user.roles.includes('owner')) el.textContent = 'Owner';
    // Akun Saya dan Jurnal memakai desain Owner untuk kedua peran.
    else if (text === 'Owner' && user.roles.includes('admin') && !user.roles.includes('owner') && el.closest('aside')) el.textContent = 'Admin';
  }
}

// Ganti nama lembaga contoh di kepala layar.
async function showTenant(doc) {
  const site = await api('/public/v1/site').catch(() => null);
  const name = site?.tenant?.name || site?.name;
  if (!name) return;
  for (const el of doc.querySelectorAll('header *, aside *')) {
    if (!el.children.length && el.textContent.includes('Bimbel Cendekia Nusantara')) el.textContent = el.textContent.replace('Bimbel Cendekia Nusantara', name);
  }
}

// Chip "Semua 9 Service Sehat" pada desain statis; diganti status sambungan API yang sebenarnya.
async function markApiStatus(doc, wired) {
  const chip = [...doc.querySelectorAll('span')].find((el) => !el.children.length && /Service Sehat/.test(el.textContent));
  if (!chip) return;
  const dot = chip.previousElementSibling;
  const box = chip.parentElement;
  if (!wired) {
    box.style.display = 'none';
    return;
  }
  try {
    await api('/platform/api/v1/tenants?limit=1');
    chip.textContent = 'API platform tersambung';
  } catch {
    chip.textContent = 'API platform tidak terjangkau';
    box?.classList.remove('bg-success-bg', 'text-on-success-bg');
    box?.classList.add('bg-warning-bg', 'text-on-warning-bg');
    dot?.classList.remove('bg-success');
    dot?.classList.add('bg-warning');
  }
}

// Menampilkan halaman desain Stitch apa adanya; layar di WIRED diisi data server.
export default function Design({ route, onLive }) {
  const navigate = useNavigate();
  const frame = useRef(null);
  const [form, setForm] = useState(null);
  const [version, setVersion] = useState(0);
  const [status, setStatus] = useState('');
  const bell = useRef(null);
  const [notifications, setNotifications] = useState(false);
  // Layar tanpa daftar peran bersifat publik.
  const wired = WIRED[route] && (!WIRED[route].roles || hasRole(...WIRED[route].roles)) ? WIRED[route] : null;

  async function onLoad() {
    const doc = frame.current.contentDocument;
    pinSidebar(doc);
    showAccount(doc, getSession()?.user);
    if (getSession() && !route.startsWith('/konsol')) showTenant(doc);
    bell.current = getSession() && /^\/(admin|keluarga|belajar)(\/|$)/.test(route) ? doc.querySelector('a[aria-label^="Notifikasi"], button[aria-label^="Notifikasi"]') : null;
    if (bell.current) {
      const current = bell.current;
      bind(current, () => setNotifications(true));
      paintBell(current, 0);
      unreadNotifications().then((n) => paintBell(current, n)).catch(() => {});
    }
    if (route.startsWith('/konsol')) markApiStatus(doc, Boolean(wired));
    if (!wired) return;
    try {
      // Pemilih cabang di kepala layar Admin berisi cabang contoh; saringan cabang ada di tiap layar.
      const switcher = doc.querySelector('#branch-switcher');
      if (switcher) {
        switcher.setAttribute('data-wired', '');
        switcher.replaceChildren(new Option('Semua Cabang Saya', ''));
      }
      const today = [...doc.querySelectorAll('header span')].find((el) => /^\s*\w{3}, \d+ \w{3} \d{4}\s*$/.test(el.textContent));
      if (today) today.textContent = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date());
      await wired.run(doc, { api, navigate, form: setForm, toast, reload: () => {
        setStatus('');
        setVersion((v) => v + 1);
      } });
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
        // Kembali ke halaman masuk bagian aplikasi yang sedang dibuka.
        const app = ['konsol', 'tentor', 'keluarga', 'belajar'].find((name) => route === `/${name}` || route.startsWith(`/${name}/`));
        navigate(app ? `/${app}/masuk` : '/masuk', { replace: true });
        return;
      }
      const target = targetOf(route, event.data, hasRole('owner'));
      if (target !== null && target !== route) navigate(target);
      else if (target === null && !handled) toast();
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [route, navigate]);

  // Data contoh desain disembunyikan sampai data server terpasang.
  const hidden = wired && status !== 'ready';
  if (import.meta.env.PROD && route.startsWith('/konsol') && route !== '/konsol/error' && !wired) {
    const admin = hasRole('super_admin');
    return (
      <main style={{ padding: '4rem 1rem', textAlign: 'center' }}>
        <p>{admin ? 'Fitur konsol ini belum tersedia.' : 'Masuk sebagai Super Admin untuk membuka konsol.'}</p>
        <button className="link" onClick={() => navigate(admin ? '/konsol' : '/konsol/masuk')}>
          {admin ? 'Kembali ke dasbor' : 'Masuk'}
        </button>
      </main>
    );
  }
  return (
    <>
      <iframe ref={frame} key={`${route}:${version}`} className="design" style={{ opacity: hidden ? 0 : 1 }} title="Layar Arkela" src={`/desain/${DESIGN[route]}.html`} onLoad={onLoad} />
      {hidden && <p className="design-status" role="status">{status || 'Memuat data…'}</p>}
      {!wired && <p className="sample-tag" role="status">Halaman contoh: tampilan ini belum tersambung ke server, semua angka dan nama di dalamnya bukan data asli.</p>}
      {!wired && onLive && <button className="live-switch" onClick={onLive}>Lihat data asli</button>}
      {notifications && <Notifications onCount={(n) => paintBell(bell.current, n)} onClose={() => setNotifications(false)} />}
      {form && <FormDialog key={form.title} spec={form} onClose={() => setForm(null)} />}
    </>
  );
}
