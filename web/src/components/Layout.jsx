import { NavLink, useNavigate } from 'react-router-dom';
import { getSession, logout } from '../lib/api.jsx';
import { toast } from '../lib/ui.jsx';
import Icon from './Icon.jsx';

// [ikon, label, path] — string tunggal = judul kelompok.
// Desain Owner hanya punya tujuh menu; layar ini memakai tampilan Admin.
export const OWNER_EXTRA = [
  ['school', 'Tentor', 'admin/tentor'], ['groups', 'Keluarga & Siswa', 'admin/keluarga'],
  ['receipt_long', 'Kuota & Tagihan', 'admin/tagihan'], ['payments', 'Payroll Tentor', 'admin/payroll'],
];
export const MENUS = {
  owner: [
    ['dashboard', 'Dashboard', ''], ['filter_alt', 'Prospek (CRM)', 'prospek'], ['description', 'Kontrak Kelas', 'kontrak'],
    ['work_outline', 'Bursa Order', 'bursa'], ['calendar_month', 'Jadwal & Sesi', 'jadwal'], ['pin_drop', 'Monitor Presensi', 'presensi'],
    ['menu_book', 'Jurnal & Evaluasi', 'jurnal'],
    ...OWNER_EXTRA,
  ],
  admin: [
    'Ringkasan', ['dashboard', 'Dasbor Operasional', ''],
    'Operasional Kelas', ['filter_alt', 'Prospek & Trial', 'prospek'], ['description', 'Kontrak Kelas', 'kontrak'], ['work_outline', 'Bursa Order', 'bursa'], ['calendar_month', 'Jadwal & Sesi', 'jadwal'], ['pin_drop', 'Monitor Presensi', 'presensi'],
    'Pengguna & Data', ['school', 'Tentor', 'tentor'], ['groups', 'Keluarga & Siswa', 'keluarga'], ['menu_book', 'Master Akademik', 'akademik'], ['apartment', 'Cabang & Ruangan', 'cabang'],
    'Keuangan', ['receipt_long', 'Kuota & Tagihan', 'tagihan'], ['payments', 'Payroll Tentor', 'payroll'],
    'Komunikasi & Lainnya', ['campaign', 'Komunikasi & Laporan', 'komunikasi'],
  ],
  platform: [
    'Utama', ['dashboard', 'Dasbor Platform', ''],
    'Tenant & Langganan', ['apartment', 'Manajemen Tenant', 'tenant'], ['layers', 'Paket & Kuota', 'paket'], ['receipt_long', 'Tagihan Langganan', 'invoice'], ['flag', 'Feature Flags', 'flag'], ['language', 'Domain & SSL', 'domain'],
    'Komunikasi & Data', ['chat', 'Kanal WhatsApp', 'whatsapp'], ['database', 'Master Data Global', 'master'], ['campaign', 'Pengumuman & Changelog', 'pengumuman'],
    'Operasional & Keamanan', ['support_agent', 'Tiket Dukungan', 'tiket'], ['monitoring', 'Pemantauan & Audit Log', 'monitor'], ['backup', 'Backup & Ekspor Data', 'backup'], ['shield_person', 'Tim Internal Arkela', 'tim'],
  ],
};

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
const DEMO_USER = { owner: ['Rina Nirmala', 'Owner'], admin: ['Dina Wulandari', 'Admin / Manajer'], platform: ['Dimas', 'Super Admin'] };

export default function Layout({ variant = 'owner', base = '', crumb, title, subtitle, tools, actions, children }) {
  const navigate = useNavigate();
  const user = getSession()?.user;
  const [demoName, role] = DEMO_USER[variant];
  const name = user?.full_name || demoName;

  async function signOut() {
    if (user) await logout();
    navigate(variant === 'platform' ? '/konsol/masuk' : '/masuk', { replace: true });
  }

  return (
    <div className={`shell ${variant}`}>
      <aside className="sidebar">
        <div className="brand"><Mark />arkela<i /></div>
        {variant === 'platform' && <span className="console-tag">PLATFORM CONSOLE</span>}
        <nav aria-label="Menu">
          {MENUS[variant].map((item) =>
            typeof item === 'string' ? (
              <p key={item} className="nav-group">{item}</p>
            ) : (
              <NavLink key={item[1]} to={`${base}/${item[2]}`.replace(/(.)\/$/, '$1')} end><Icon name={item[0]} />{item[1]}</NavLink>
            ),
          )}
        </nav>
        <div className="side-foot">
          <NavLink className="account" to={variant === 'platform' ? `${base}/tim` : `${base}/akun`}>
            <span className="avatar">{initials(name)}</span>
            <div>
              <p>{variant === 'owner' ? 'Akun Saya' : name}<em>{role}</em></p>
              {variant === 'owner' && <small>{name}</small>}
            </div>
          </NavLink>
          <button className="signout" onClick={signOut}><Icon name="logout" />Logout</button>
        </div>
      </aside>

      <div className="content">
        <header className="topbar">
          <div className="topbar-title">
            <div>
              {crumb && <p className="crumb">{crumb}</p>}
              <h1>{title}</h1>
              {subtitle && <p>{subtitle}</p>}
            </div>
            {tools}
          </div>
          <div className="topbar-actions">
            {actions}
            {variant !== 'owner' && <button className="bell" aria-label="Notifikasi" onClick={() => toast('Belum ada notifikasi.')}><Icon name="notifications" /></button>}
          </div>
        </header>
        <main className="page">{children}</main>
      </div>
    </div>
  );
}
