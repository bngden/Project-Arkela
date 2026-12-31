import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { BackOffice, Mobile } from './components/Screen.jsx';
import Design from './components/Design.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Leads from './pages/Leads.jsx';
import Login from './pages/Login.jsx';
import Profil from './pages/Profil.jsx';
import { homeOf, Index, MagicLink, PlatformLogin, PortalLogin } from './pages/Public.jsx';
import { canUseBackOffice, getSession } from './lib/api.jsx';
import { hasRole, Toast } from './lib/ui.jsx';
import { DESIGN } from './screens/design.jsx';
import { LIVE } from './screens/live.jsx';
import './styles.css';

// Halaman yang boleh dibuka tanpa akun; '/' mengarahkan pengunjung ke /profil.
const PUBLIC = ['/', '/profil', '/karir', '/keluarga/masuk', '/belajar/masuk', '/konsol/error'];
const AREAS = [['/konsol', ['super_admin'], '/konsol/masuk'], ['/tentor', ['tutor'], '/tentor/masuk'], ['/keluarga', ['parent'], '/masuk'], ['/belajar', ['student'], '/masuk'], ['/setup', ['owner'], '/masuk']];

// Tujuan pengalihan bila akun belum masuk atau perannya tidak sesuai. Data tetap dijaga server.
function guard(route) {
  if (PUBLIC.includes(route)) return null;
  const [, roles, loginPage] = AREAS.find(([base]) => route === base || route.startsWith(`${base}/`)) || ['', ['owner', 'admin'], '/masuk'];
  if (hasRole(...roles)) return null;
  const user = getSession()?.user;
  return user ? homeOf(user) : loginPage;
}

// Bawaan: tampilan desain. "Lihat data asli" membuka data server untuk akun yang sesuai.
function Page() {
  const route = useLocation().pathname.replace(/(.)\/$/, '$1');
  const [showLive, setShowLive] = useState(false);
  // Menu dasbor memakai alamat pendek; sebagian layar hanya ada di bawah /admin.
  if (!DESIGN[route]) return <Navigate to={DESIGN[`/admin${route}`] ? `/admin${route}` : '/layar'} replace />;
  const redirect = guard(route);
  if (redirect) return <Navigate to={redirect} replace />;

  const signedInOffice = canUseBackOffice(getSession()?.user);
  // Pengunjung umum melihat profil lembaga lebih dulu; tombol Masuk ada di sana.
  if (route === '/' && !signedInOffice) return <Navigate to="/profil" replace />;
  // Admin/Manajer punya tampilan sendiri.
  if (hasRole('admin') && !hasRole('owner') && route !== '/' && route !== '/prospek' && DESIGN[`/admin${route}`]) return <Navigate to={`/admin${route}`} replace />;
  // Dashboard dan Prospek sudah tersambung penuh ke server.
  if (signedInOffice && route === '/') return <Dashboard />;
  if (signedInOffice && route === '/prospek') return <Leads />;

  const isAdminRoute = route === '/admin' || route.startsWith('/admin/');
  const live = LIVE[route] || (isAdminRoute ? LIVE[route.slice('/admin'.length)] : undefined);
  const canLive = Boolean(live) && hasRole(...live.roles);
  if (showLive && canLive) {
    const app = ['tentor', 'keluarga'].find((name) => route === `/${name}` || route.startsWith(`/${name}/`));
    const platform = route.startsWith('/konsol');
    const variant = platform ? 'platform' : isAdminRoute || (hasRole('admin') && !hasRole('owner')) ? 'admin' : 'owner';
    return (
      <>
        {app ? <Mobile live={live} app={app} path={route} /> : <BackOffice live={live} variant={variant} base={platform ? '/konsol' : isAdminRoute ? '/admin' : ''} />}
        <button className="live-switch" onClick={() => setShowLive(false)}>Lihat desain</button>
      </>
    );
  }
  return <Design route={route} onLive={canLive ? () => setShowLive(true) : undefined} />;
}

function Screens() {
  return <Page key={useLocation().pathname} />;
}

const titleOf = (slug) => slug.replace(/_(admin_manajer|super_admin|tentor_pwa|keluarga_pwa|belajar_pwa)$/, '').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
const section = (title, test) => [title, Object.entries(DESIGN).filter(([route]) => test(route)).map(([route, slug]) => [route, titleOf(slug)])];
const under = (base) => (route) => route === base || route.startsWith(`${base}/`);
const APPS = ['/admin', '/konsol', '/tentor', '/keluarga', '/belajar', '/profil', '/karir', '/setup'];
const groups = [
  section('Owner', (r) => !APPS.some((base) => under(base)(r))),
  section('Admin / Manajer', under('/admin')),
  section('Super Admin', under('/konsol')),
  section('Aplikasi Tentor', under('/tentor')),
  section('Aplikasi Keluarga', under('/keluarga')),
  section('Aplikasi Siswa', under('/belajar')),
];

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Routes>
      <Route path="/profil" element={<Profil />} />
      <Route path="/masuk" element={<Login />} />
      <Route path="/masuk/tautan" element={<MagicLink />} />
      {/* Alamat yang dikirim server lewat WhatsApp. */}
      <Route path="/auth/magic-link" element={<MagicLink />} />
      <Route path="/konsol/masuk" element={<PlatformLogin />} />
      <Route path="/tentor/masuk" element={<PortalLogin />} />
      <Route path="/layar" element={<Index groups={groups} />} />
      <Route path="*" element={<Screens />} />
    </Routes>
    <Toast />
  </BrowserRouter>,
);
