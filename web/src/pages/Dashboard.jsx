import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import Layout from '../components/Layout.jsx';
import { api } from '../lib/api.jsx';
import { useList } from '../lib/useList.jsx';
import { hasRole } from '../lib/ui.jsx';
import { directory } from '../wire/data.jsx';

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

const count = (list, n = list.items.length) => (list.loading || list.error ? '–' : `${n}${list.more ? '+' : ''}`);

function Status({ list, empty }) {
  if (list.loading) return <p className="empty">Memuat…</p>;
  if (list.error) return <p className="empty error">{list.error}</p>;
  if (!list.items.length) return <p className="empty">{empty}</p>;
  return null;
}

function Stat({ title, icon, tone, value, note, to }) {
  return (
    <article className="card stat">
      <div>
        <span>{title}</span>
        <span className={`icon-box ${tone}`}><Icon name={icon} /></span>
      </div>
      <strong>{value}</strong>
      {to ? <Link to={to}>{note} →</Link> : <small className={tone}>{note}</small>}
    </article>
  );
}

function CardHead({ title, sub, children }) {
  return (
    <div className="card-head">
      <div>
        <h2>{title}</h2>
        <p>{sub}</p>
      </div>
      {children}
    </div>
  );
}

export default function Dashboard() {
  const [branch, setBranch] = useState('');
  const scope = branch ? `&branch_id=${branch}` : '';

  const branches = useList('/api/v1/branches?limit=100');
  const tutors = useList('/api/v1/tutors?limit=100');
  const leads = useList(`/api/v1/leads?limit=100${scope}`);
  const contracts = useList(`/api/v1/contracts?limit=100${scope}`);
  const orders = useList(`/api/v1/job-orders?status=open&limit=100${scope}`);
  const sessions = useList(`/api/v1/sessions?date=${today()}&limit=100${scope}`);

  const subjects = useList('/api/v1/subjects');
  // Nama siswa hanya ada di data keluarga; bila gagal dimuat, yang tampil jumlahnya.
  const [dir, setDir] = useState(null);
  useEffect(() => {
    directory(api).then(setDir).catch(() => {});
  }, []);
  // Mapel hanya ada di detail kontrak.
  const [details, setDetails] = useState({});
  const contractIds = [...new Set(sessions.items.map((s) => s.contract_id))].join(',');
  useEffect(() => {
    contractIds.split(',').filter(Boolean).forEach((id) => {
      api(`/api/v1/contracts/${id}`).then((c) => setDetails((old) => ({ ...old, [id]: c }))).catch(() => {});
    });
  }, [contractIds]);
  const subjectName = Object.fromEntries(subjects.items.map((s) => [s.id, s.name]));
  // Server menyimpan ID mapel pada tiket; ID yang tidak dikenal tidak ditampilkan.
  const named = (text = '') => String(text || '').replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, (id) => subjectName[id] || '').replace(/^[\s,]+|[\s,]+$/g, '');
  const contractById = Object.fromEntries(contracts.items.map((c) => [c.id, c]));

  const tutorName = Object.fromEntries(tutors.items.map((t) => [t.id, t.full_name || t.name]));
  const byStatus = (list, status) => list.items.filter((x) => x.status === status).length;
  const pending = contracts.items.filter((c) => c.status === 'open' || c.status === 'tentative').length;
  const disputed = byStatus(sessions, 'disputed');
  const pipelineTotal = PIPELINE.reduce((sum, [key]) => sum + byStatus(leads, key), 0);
  const followUps = [
    [disputed, 'Sesi Disengketakan', 'Perlu ditinjau hari ini', 'wrong_location', 'danger', 'Buka Monitor', '/presensi'],
    [pending, 'Kontrak Belum Punya Tentor', 'Status open atau tentatif', 'lock_clock', 'warning', 'Buka Kontrak', '/kontrak'],
    [orders.items.length, 'Tiket Bursa Terbuka', 'Menunggu penetapan tentor', 'work_outline', 'info', 'Lihat Bursa', '/bursa'],
    [byStatus(leads, 'new'), 'Prospek Belum Dihubungi', 'Segera hubungi orang tua', 'person_add', 'info', 'Buka CRM', '/prospek'],
  ].filter(([n]) => n > 0);

  return (
    <Layout
      variant={hasRole('owner') ? 'owner' : 'admin'}
      title="Dashboard Operasional"
      tools={
        <div className="branch">
          <Icon name="storefront" size={16} />
          <select value={branch} onChange={(e) => setBranch(e.target.value)} aria-label="Cabang">
            <option value="">Semua Cabang</option>
            {branches.items.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
      }
      actions={
        <>
          <time className="date-pill"><Icon name="today" size={16} />{longDate.format(new Date())}</time>
          <Link className="btn primary" to="/prospek" state={{ add: true }}><Icon name="add" />Input Prospek</Link>
        </>
      }
    >
      <section className="stats" aria-label="Ringkasan KPI">
        <Stat title="Prospek Baru" icon="person_add" tone="info" value={count(leads, byStatus(leads, 'new'))} note="Lihat CRM" to="/prospek" />
        <Stat title="Kontrak Terbuka" icon="pending_actions" tone="warning" value={count(contracts, pending)} note="Belum punya tentor / tentatif" />
        <Stat title="Tiket Bursa Aktif" icon="assignment_ind" tone="primary" value={count(orders)} note="Menunggu penetapan tentor" />
        <Stat title="Sesi Hari Ini" icon="event_available" tone="danger" value={count(sessions)} note={`${disputed} sesi perlu ditinjau`} />
      </section>

      <div className="row wide">
        <section className="card flush">
          <CardHead title="Ringkasan Sesi & Presensi Hari Ini" sub="Pantauan sesi berjalan, laporan masuk, dan deviasi lokasi.">
            <Link className="link" to="/jadwal">Semua Sesi →</Link>
          </CardHead>
          <div className="scroll">
            <table>
              <thead><tr><th>Waktu</th><th>Siswa / Mapel</th><th>Mode</th><th>Tentor</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>
                {sessions.items.map((s) => {
                  const [label, tone] = SESSION_STATUS[s.status] || [s.status, 'neutral'];
                  return (
                    <tr key={s.id}>
                      <td className="mono">{clock.format(new Date(s.starts_at))}</td>
                      <td>
                        <b>{dir ? dir.students(s.student_ids) : `${s.student_ids?.length || 0} siswa`}</b>
                        <span>{(details[s.contract_id]?.subject_ids || []).map((id) => subjectName[id]).filter(Boolean).join(', ')}</span>
                        <span className="mono">{contractById[s.contract_id]?.code}</span>
                      </td>
                      <td><span className={`tag ${s.mode === 'online' ? 'info' : 'neutral'}`}>{MODE[s.mode] || s.mode}</span></td>
                      <td>{tutorName[s.tutor_id] || '—'}</td>
                      <td><span className={`chip ${tone}`}>{label}</span></td>
                      <td><Link className="link underline" to="/jadwal">Tinjau</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Status list={sessions} empty="Belum ada sesi hari ini." />
        </section>

        <section className="card">
          <CardHead title="Perlu Tindak Lanjut" sub="Prioritas tindakan operasional hari ini.">
            <span className="chip danger">{followUps.reduce((sum, [n]) => sum + n, 0)} Item</span>
          </CardHead>
          {followUps.length === 0 && <p className="empty">Tidak ada yang tertunda.</p>}
          <ul className="follow">
            {followUps.map(([n, title, note, icon, tone, action, to]) => (
              <li key={title}>
                <span className={`icon-box ${tone}`}><Icon name={icon} /></span>
                <div><b>{n} {title}</b><span>{note}</span></div>
                <Link className="btn small" to={to}>{action}</Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="row">
        <section className="card">
          <CardHead title="Pipeline Prospek Ringkas" sub={`Distribusi ${pipelineTotal} prospek aktif berdasarkan tahapan CRM.`}>
            <Link className="link" to="/prospek">Detail CRM →</Link>
          </CardHead>
          <Status list={leads} empty="Belum ada prospek." />
          <div className="bar">
            {PIPELINE.map(([key]) => byStatus(leads, key) > 0 && <i key={key} className={key} style={{ flexGrow: byStatus(leads, key) }}>{byStatus(leads, key)}</i>)}
          </div>
          <div className="legend">
            {PIPELINE.filter(([key]) => key !== 'negotiation' || byStatus(leads, key) > 0).map(([key, label]) => (
              <div key={key}>
                <span><i className={key} />{label}</span>
                <b>{byStatus(leads, key)} <small>({pipelineTotal ? Math.round((byStatus(leads, key) / pipelineTotal) * 100) : 0}%)</small></b>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <CardHead title="Status Tiket Bursa Order Terbaru" sub="Lowongan kebutuhan tentor yang siap ditinjau dan ditetapkan.">
            <Link className="link" to="/bursa">Lihat Bursa →</Link>
          </CardHead>
          <Status list={orders} empty="Tidak ada tiket terbuka." />
          {orders.items.length > 0 && (
            <ul className="orders">
              {orders.items.slice(0, 3).map((o) => (
                <li key={o.id}>
                  <span className="code">{o.code}</span>
                  <div>
                    <b>{[o.district, named(o.subjects_text)].filter(Boolean).join(' · ') || o.level_text}</b>
                    <span>{[MODE[o.mode] || o.mode, o.level_text].filter(Boolean).join(' · ')}</span>
                  </div>
                  <Link className="btn small" to="/bursa">Tetapkan</Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Layout>
  );
}
