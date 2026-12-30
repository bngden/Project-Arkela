import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, getSession, logout } from '../lib/api.jsx';

const MENU = ['Dashboard', 'Prospek (CRM)', 'Kontrak Kelas', 'Bursa Order', 'Jadwal & Sesi', 'Monitor Presensi', 'Jurnal & Evaluasi'];
const MODE = { home_visit: 'Home Visit', branch: 'Tatap Muka', online: 'Online' };
const SESSION_STATUS = {
  scheduled: ['Terjadwal', 'neutral'],
  on_hold: ['Ditahan', 'warning'],
  ongoing: ['Berlangsung', 'info'],
  done: ['Selesai', 'success'],
  reported: ['Selesai & Lapor', 'success'],
  disputed: ['Disputed', 'danger'],
  rescheduled: ['Dijadwal Ulang', 'warning'],
  cancelled: ['Dibatalkan', 'neutral'],
  no_show: ['Tidak Hadir', 'danger'],
};
const PIPELINE = [
  ['new', 'Baru'],
  ['contacted', 'Dihubungi'],
  ['trial', 'Trial'],
  ['negotiation', 'Negosiasi'],
  ['converted', 'Konversi'],
];

const clock = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' });
const longDate = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
// Tanggal lokal dalam format YYYY-MM-DD.
const today = () => new Intl.DateTimeFormat('en-CA').format(new Date());

// Setiap sumber data dimuat terpisah: satu service mati tidak mengosongkan seluruh dashboard.
function useList(path) {
  const [state, setState] = useState({ loading: true, items: [], more: false, error: '' });
  useEffect(() => {
    let alive = true;
    setState({ loading: true, items: [], more: false, error: '' });
    api(path)
      .then((res) => alive && setState({ loading: false, items: res.items || res.data || [], more: Boolean(res.next_cursor), error: '' }))
      .catch((err) => alive && setState({ loading: false, items: [], more: false, error: err.message }));
    return () => {
      alive = false;
    };
  }, [path]);
  return state;
}

const count = (list, n = list.items.length) => (list.loading || list.error ? '–' : `${n}${list.more ? '+' : ''}`);

function Status({ list, empty }) {
  if (list.loading) return <p className="empty">Memuat…</p>;
  if (list.error) return <p className="empty error">{list.error}</p>;
  if (!list.items.length) return <p className="empty">{empty}</p>;
  return null;
}

function Stat({ title, value, note, tone = 'info' }) {
  return (
    <div className="card stat">
      <span>{title}</span>
      <strong>{value}</strong>
      <small className={tone}>{note}</small>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = getSession();
  const [branch, setBranch] = useState('');
  const scope = branch ? `&branch_id=${branch}` : '';

  const branches = useList('/api/v1/branches?limit=100');
  const tutors = useList('/api/v1/tutors?limit=100');
  const leads = useList(`/api/v1/leads?limit=100${scope}`);
  const contracts = useList(`/api/v1/contracts?limit=100${scope}`);
  const orders = useList(`/api/v1/job-orders?status=open&limit=100${scope}`);
  const sessions = useList(`/api/v1/sessions?date=${today()}&limit=100${scope}`);

  const tutorName = Object.fromEntries(tutors.items.map((t) => [t.id, t.full_name || t.name]));
  const byStatus = (list, status) => list.items.filter((x) => x.status === status).length;
  const pending = contracts.items.filter((c) => c.status === 'open' || c.status === 'tentative').length;
  const disputed = byStatus(sessions, 'disputed');
  const pipelineTotal = PIPELINE.reduce((sum, [key]) => sum + byStatus(leads, key), 0);
  const followUps = [
    [disputed, 'sesi disengketakan', 'Perlu ditinjau hari ini.'],
    [pending, 'kontrak belum punya tentor tetap', 'Status open atau tentatif.'],
    [orders.items.length, 'tiket bursa masih terbuka', 'Menunggu penetapan tentor.'],
    [byStatus(leads, 'new'), 'prospek baru belum dihubungi', 'Segera hubungi orang tua.'],
  ].filter(([n]) => n > 0);

  async function signOut() {
    await logout();
    navigate('/masuk', { replace: true });
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="wordmark">arkela<i /></div>
        <nav>
          {MENU.map((item, i) => (
            <button key={item} className={i === 0 ? 'active' : ''} disabled={i > 0} title={i > 0 ? 'Segera hadir' : undefined}>
              {item}
            </button>
          ))}
        </nav>
        <div className="account">
          <b>{user.full_name}</b>
          <span>{user.roles.includes('owner') ? 'Owner' : 'Admin'}</span>
        </div>
        <button className="signout" onClick={signOut}>Logout</button>
      </aside>

      <div className="content">
        <header>
          <h1>Dashboard Operasional</h1>
          <select value={branch} onChange={(e) => setBranch(e.target.value)} aria-label="Cabang">
            <option value="">Semua Cabang</option>
            {branches.items.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <time>{longDate.format(new Date())}</time>
        </header>

        <div className="page">
          <div className="stats">
            <Stat title="Prospek Baru" value={count(leads, byStatus(leads, 'new'))} note="Belum dihubungi" />
            <Stat title="Kontrak Terbuka" value={count(contracts, pending)} note="Belum punya tentor / tentatif" tone="warning" />
            <Stat title="Tiket Bursa Aktif" value={count(orders)} note="Status terbuka" />
            <Stat title="Sesi Hari Ini" value={count(sessions)} note={`${disputed} sesi disengketakan`} tone={disputed ? 'danger' : 'info'} />
          </div>

          <div className="row wide">
            <section className="card">
              <h3>Ringkasan Sesi &amp; Presensi Hari Ini</h3>
              <p className="sub">Pantauan sesi berjalan dan laporan masuk.</p>
              <Status list={sessions} empty="Belum ada sesi hari ini." />
              {sessions.items.length > 0 && (
                <div className="scroll">
                  <table>
                    <thead><tr><th>Waktu</th><th>Mode</th><th>Tentor</th><th>Siswa</th><th>Status</th></tr></thead>
                    <tbody>
                      {sessions.items.map((s) => {
                        const [label, tone] = SESSION_STATUS[s.status] || [s.status, 'neutral'];
                        return (
                          <tr key={s.id}>
                            <td className="mono">{clock.format(new Date(s.starts_at))}</td>
                            <td><span className="chip neutral">{MODE[s.mode] || s.mode}</span></td>
                            <td>{tutorName[s.tutor_id] || '—'}</td>
                            <td>{s.student_ids?.length || 0} siswa</td>
                            <td><span className={`chip ${tone}`}>{label}</span></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="card">
              <h3>Perlu Tindak Lanjut</h3>
              <p className="sub">Prioritas tindakan operasional hari ini.</p>
              {followUps.length === 0 && <p className="empty">Tidak ada yang tertunda.</p>}
              <ul className="list">
                {followUps.map(([n, title, note]) => (
                  <li key={title}><div><b>{n} {title}</b><span>{note}</span></div></li>
                ))}
              </ul>
            </section>
          </div>

          <div className="row">
            <section className="card">
              <h3>Pipeline Prospek Ringkas</h3>
              <p className="sub">Distribusi {pipelineTotal} prospek berdasarkan tahapan CRM.</p>
              <Status list={leads} empty="Belum ada prospek." />
              {pipelineTotal > 0 && (
                <>
                  <div className="bar">
                    {PIPELINE.map(([key]) => <i key={key} className={key} style={{ flexGrow: byStatus(leads, key) }} />)}
                  </div>
                  <div className="legend">
                    {PIPELINE.map(([key, label]) => (
                      <div key={key}><span><i className={key} />{label}</span><b>{byStatus(leads, key)}</b></div>
                    ))}
                  </div>
                </>
              )}
            </section>

            <section className="card">
              <h3>Tiket Bursa Order Terbaru</h3>
              <p className="sub">Kebutuhan tentor yang masih terbuka.</p>
              <Status list={orders} empty="Tidak ada tiket terbuka." />
              <ul className="list">
                {orders.items.slice(0, 5).map((o) => (
                  <li key={o.id}>
                    <span className="code">{o.code}</span>
                    <div>
                      <b>{[o.district, o.subjects_text].filter(Boolean).join(' · ')}</b>
                      <span>{[MODE[o.mode] || o.mode, o.level_text].filter(Boolean).join(' · ')}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
