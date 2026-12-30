import { NavLink, useNavigate } from 'react-router-dom';
import { getSession, logout } from '../lib/api.jsx';
import Icon from './Icon.jsx';

// Menu tanpa `to` belum dikerjakan.
const MENU = [
  ['dashboard', 'Dashboard', '/'],
  ['filter_alt', 'Prospek (CRM)', '/prospek'],
  ['description', 'Kontrak Kelas'],
  ['work_outline', 'Bursa Order'],
  ['calendar_month', 'Jadwal & Sesi'],
  ['pin_drop', 'Monitor Presensi'],
  ['menu_book', 'Jurnal & Evaluasi'],
];

// Tanda "A" Arkela versi putih untuk latar gelap (dari desain Stitch).
function Mark() {
  return (
    <svg width="24" height="24" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M16 5L7 26M16 5L25 26M10.5 18.5H21.5" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="16" cy="5" r="2.5" fill="#fff" />
      <circle cx="7" cy="26" r="2.5" fill="#fff" />
      <circle cx="25" cy="26" r="2.5" fill="#fff" />
      <rect x="22" y="4" width="4" height="4" fill="#f26b3a" />
    </svg>
  );
}

const initials = (name) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

export default function Layout({ title, subtitle, tools, actions, children }) {
  const navigate = useNavigate();
  const { user } = getSession();

  async function signOut() {
    await logout();
    navigate('/masuk', { replace: true });
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><Mark />arkela<i /></div>
        <nav aria-label="Menu Operasional">
          {MENU.map(([icon, label, to]) =>
            to ? (
              <NavLink key={label} to={to} end><Icon name={icon} />{label}</NavLink>
            ) : (
              <button key={label} disabled title="Segera hadir"><Icon name={icon} />{label}</button>
            ),
          )}
        </nav>
        <div className="side-foot">
          <div className="account">
            <span className="avatar">{initials(user.full_name)}</span>
            <div>
              <p>Akun Saya<em>{user.roles.includes('owner') ? 'Owner' : 'Admin'}</em></p>
              <small>{user.full_name}</small>
            </div>
          </div>
          <button className="signout" onClick={signOut}><Icon name="logout" />Logout</button>
        </div>
      </aside>

      <div className="content">
        <header className="topbar">
          <div className="topbar-title">
            <div>
              <h1>{title}</h1>
              {subtitle && <p>{subtitle}</p>}
            </div>
            {tools}
          </div>
          <div className="topbar-actions">{actions}</div>
        </header>
        <main className="page">{children}</main>
      </div>
    </div>
  );
}
