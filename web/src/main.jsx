import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { BackOffice, Mobile } from './components/Screen.jsx';
import { MENUS } from './components/Layout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Leads from './pages/Leads.jsx';
import Login from './pages/Login.jsx';
import { Index, MagicLink, PlatformLogin, PortalLogin, Profile, Wizard } from './pages/Public.jsx';
import { canUseBackOffice, getSession } from './lib/api.jsx';
import { demoForced, hasRole, Toast } from './lib/ui.jsx';
import { adminDashboard, admin } from './screens/admin.jsx';
import { dashboardDemo, leadsDemo, owner } from './screens/owner.jsx';
import { platform } from './screens/platform.jsx';
import { belajar, keluarga, tentor } from './screens/pwa.jsx';
import './styles.css';

// Admin memakai menu dan warna sendiri; /admin/* membuka tampilan itu untuk pratinjau.
const variantNow = () => (hasRole('admin') && !hasRole('owner') ? 'admin' : 'owner');
const demoDashboard = (variant) => ({ title: variant === 'admin' ? 'Dasbor Operasional' : 'Dashboard Operasional', actions: ['*Input Prospek'], blocks: variant === 'admin' ? adminDashboard : dashboardDemo });
const demoLeads = { title: 'Prospek (CRM)', sub: 'Kelola prospek manual & website, jadwal trial class, dan evaluasi trial', actions: ['*Input Prospek Manual'], blocks: leadsDemo };

// Dashboard dan Prospek: halaman asli bila sudah login, data contoh bila belum atau mode contoh.
function Home({ variant, base }) {
  const forced = base === '/admin';
  if (!canUseBackOffice(getSession()?.user) && !forced) return demoForced() ? <BackOffice screen={demoDashboard(variant)} variant={variant} base={base} /> : <Navigate to="/masuk" replace />;
  return demoForced() || !canUseBackOffice(getSession()?.user) ? <BackOffice screen={demoDashboard(variant)} variant={variant} base={base} /> : <Dashboard />;
}

function Prospects({ variant, base }) {
  return demoForced() || !canUseBackOffice(getSession()?.user) ? <BackOffice screen={demoLeads} variant={variant} base={base} /> : <Leads />;
}

// Susunan layar back-office: layar khusus admin ditambah layar bersama milik owner.
const office = [...owner, ...admin];

function officeRoutes(base, variantOf) {
  return [
    <Route key={`${base}-home`} path={base || '/'} element={<Home variant={variantOf()} base={base} />} />,
    <Route key={`${base}-lead`} path={`${base}/prospek`} element={<Prospects variant={variantOf()} base={base} />} />,
    ...office.map((s) => <Route key={`${base}/${s.path}`} path={`${base}/${s.path}`} element={<BackOffice screen={s} variant={variantOf()} base={base} />} />),
  ];
}

const links = (base, list) => list.map((s) => [`${base}${s.path ? `/${s.path}` : ''}`, s.title || s.head[0]]);
const groups = [
  ['Owner', [['/', 'Dashboard'], ['/prospek', 'Prospek (CRM)'], ...links('', owner)]],
  ['Admin / Manajer', [['/admin', 'Dasbor Operasional'], ...links('/admin', MENUS.admin.filter((m) => Array.isArray(m) && m[2]).map(([, title, path]) => ({ title, path })))]],
  ['Super Admin', links('/konsol', platform)],
  ['Aplikasi Tentor', links('/tentor', tentor)],
  ['Aplikasi Keluarga', links('/keluarga', keluarga)],
  ['Aplikasi Siswa', links('/belajar', belajar)],
];

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Routes>
      <Route path="/masuk" element={<Login />} />
      <Route path="/masuk/tautan" element={<MagicLink />} />
      <Route path="/konsol/masuk" element={<PlatformLogin />} />
      <Route path="/profil" element={<Profile />} />
      <Route path="/karir" element={<Profile careers />} />
      <Route path="/setup" element={<Wizard />} />
      <Route path="/layar" element={<Index groups={groups} />} />
      {officeRoutes('', variantNow)}
      {officeRoutes('/admin', () => 'admin')}
      {platform.map((s) => <Route key={`k-${s.path}`} path={`/konsol/${s.path}`} element={<BackOffice screen={s} variant="platform" base="/konsol" />} />)}
      {[['tentor', tentor], ['keluarga', keluarga], ['belajar', belajar]].flatMap(([app, list]) => [
        <Route key={`${app}-in`} path={`/${app}/masuk`} element={<PortalLogin app={app} />} />,
        ...list.map((s) => <Route key={`${app}-${s.path}`} path={`/${app}/${s.path}`} element={<Mobile screen={s} app={app} />} />),
      ])}
      <Route path="*" element={<Navigate to="/layar" replace />} />
    </Routes>
    <Toast />
  </BrowserRouter>,
);
