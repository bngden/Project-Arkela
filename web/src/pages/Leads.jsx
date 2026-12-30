import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import Layout from '../components/Layout.jsx';
import Modal from '../components/Modal.jsx';
import { api } from '../lib/api.jsx';
import { useList } from '../lib/useList.jsx';
import { DemoBar, hasRole, toast } from '../lib/ui.jsx';

const STATUS = {
  new: 'Baru',
  contacted: 'Dihubungi',
  trial: 'Trial Dijadwalkan',
  negotiation: 'Negosiasi',
  converted: 'Konversi',
  lost: 'Batal',
};
// Salinan mesin status `lead` di packages/contracts/src/statuses.js; backend tetap yang memvalidasi.
const NEXT = {
  new: ['contacted', 'lost'],
  contacted: ['trial', 'negotiation', 'converted', 'lost'],
  trial: ['negotiation', 'converted', 'lost'],
  negotiation: ['converted', 'lost'],
  converted: [],
  lost: [],
};
const SOURCE = {
  website: 'Website',
  instagram: 'Instagram',
  facebook_ads: 'Facebook Ads',
  referral: 'Rujukan',
  walk_in: 'Walk-in',
  other: 'Lainnya',
};
// Empat kolom utama sesuai desain; status lain hanya muncul bila ada datanya.
const MAIN_COLUMNS = ['new', 'contacted', 'trial', 'converted'];
const SOURCE_TONE = { website: 'info', instagram: 'primary', referral: 'success', walk_in: 'warning' };
const when = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function Leads() {
  const [filter, setFilter] = useState({ q: '', branch: '', source: '', status: '' });
  const [version, setVersion] = useState(0);
  const location = useLocation();
  const [adding, setAdding] = useState(Boolean(location.state?.add));
  const [view, setView] = useState('kanban');
  const [selected, setSelected] = useState(null);

  const query = new URLSearchParams({ limit: '100' });
  if (filter.branch) query.set('branch_id', filter.branch);
  if (filter.source) query.set('source', filter.source);

  const branches = useList('/api/v1/branches?limit=100');
  const leads = useList(`/api/v1/leads?${query}`, version);
  const branchName = Object.fromEntries(branches.items.map((b) => [b.id, b.name]));

  const set = (key) => (e) => setFilter({ ...filter, [key]: e.target.value });
  const needle = filter.q.trim().toLowerCase();
  const shown = leads.items.filter((l) => (!filter.status || l.status === filter.status)).filter((l) => !needle || `${l.parent_name} ${l.student_name || ''} ${l.phone}`.toLowerCase().includes(needle));
  const reload = () => setVersion((v) => v + 1);

  return (
    <Layout
      variant={hasRole('owner') ? 'owner' : 'admin'}
      title="Prospek (CRM)"
      subtitle="Kelola prospek manual & website, jadwal trial class, dan evaluasi trial"
      actions={
        <>
          <div className="toggle">
            <button aria-pressed={view === 'kanban'} onClick={() => setView('kanban')}><Icon name="view_kanban" size={16} />Kanban</button>
            <button aria-pressed={view === 'list'} onClick={() => setView('list')}><Icon name="format_list_bulleted" size={16} />Daftar</button>
          </div>
          <button className="btn primary" onClick={() => setAdding(true)}><Icon name="add" />Input Prospek Manual</button>
        </>
      }
    >
      <DemoBar live />
      <section className="card filters" aria-label="Filter Prospek">
        <div className="field">
          <Icon name="search" />
          <input type="search" placeholder="Cari nama orang tua / siswa..." aria-label="Cari prospek" value={filter.q} onChange={set('q')} />
        </div>
        <select aria-label="Cabang" value={filter.branch} onChange={set('branch')}>
          <option value="">Cabang: Semua</option>
          {branches.items.map((b) => <option key={b.id} value={b.id}>Cabang: {b.name}</option>)}
        </select>
        <select aria-label="Sumber" value={filter.source} onChange={set('source')}>
          <option value="">Sumber: Semua</option>
          {Object.entries(SOURCE).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <select aria-label="Status" value={filter.status} onChange={set('status')}>
          <option value="">Status: Semua</option>
          {Object.entries(STATUS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </section>

      {leads.loading && <p className="empty">Memuat…</p>}
      {leads.error && <p className="empty error" role="alert">{leads.error}</p>}
      {leads.more && <p className="empty">Menampilkan 100 prospek terbaru.</p>}

      {!leads.loading && !leads.error && view === 'kanban' && (
        <div className="kanban">
          {Object.entries(STATUS).map(([status, label]) => {
            const cards = shown.filter((l) => l.status === status);
            if (!MAIN_COLUMNS.includes(status) && !cards.length) return null;
            return (
              <section key={status} className={`column ${status}`}>
                <h2>{label}<span>{cards.length}</span></h2>
                {cards.map((l) => (
                  <article key={l.id} className="lead-card">
                    <button className="lead-open" onClick={() => setSelected(l)}>{[l.parent_name, l.student_name].filter(Boolean).join(' · ')}</button>
                    <span className="tags">
                      <span className={`tag ${SOURCE_TONE[l.source] || 'neutral'}`}>{SOURCE[l.source] || l.source}</span>
                      {branchName[l.branch_id] && <span className="tag neutral">{branchName[l.branch_id]}</span>}
                    </span>
                    <p>{[l.subjects_text, l.level_text].filter(Boolean).join(' · ')}</p>
                    <div>
                      {l.notes && <p className="clamp">{l.notes}</p>}
                      <time className="mono">{when.format(new Date(l.created_at))}</time>
                    </div>
                    {status === 'contacted' && <button type="button" className="btn outline" onClick={() => toast()}>Jadwalkan Trial</button>}
                    {status === 'trial' && <button type="button" className="btn outline" onClick={() => toast()}>Isi Evaluasi Trial</button>}
                  </article>
                ))}
              </section>
            );
          })}
        </div>
      )}

      {!leads.loading && !leads.error && view === 'list' && (
        <section className="card flush scroll">
          <table>
            <thead><tr><th>Orang Tua / Siswa</th><th>Mapel</th><th>Sumber</th><th>Status</th><th>Dibuat</th><th>Aksi</th></tr></thead>
            <tbody>
              {shown.map((l) => (
                <tr key={l.id}>
                  <td><b>{l.parent_name}</b><span>{l.student_name}</span></td>
                  <td>{[l.subjects_text, l.level_text].filter(Boolean).join(' · ')}</td>
                  <td><span className={`tag ${SOURCE_TONE[l.source] || 'neutral'}`}>{SOURCE[l.source] || l.source}</span></td>
                  <td>{STATUS[l.status]}</td>
                  <td className="mono">{when.format(new Date(l.created_at))}</td>
                  <td><button className="link underline" onClick={() => setSelected(l)}>Buka</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!shown.length && <p className="empty">Tidak ada prospek.</p>}
        </section>
      )}

      {adding && <NewLead branches={branches.items} onClose={() => setAdding(false)} onSaved={reload} />}
      {selected && <LeadDetail key={selected.id} lead={selected} onClose={() => setSelected(null)} onSaved={reload} />}
    </Layout>
  );
}

function NewLead({ branches, onClose, onSaved }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    // Kolom kosong tidak dikirim: skema backend menolak string kosong untuk email dan cabang.
    const body = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));
    setBusy(true);
    setError('');
    try {
      await api('/api/v1/leads', { method: 'POST', body });
      onSaved();
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Input Prospek Manual" onClose={onClose}>
      <form onSubmit={submit}>
        <label>Nama orang tua<input name="parent_name" required maxLength="120" /></label>
        <label>Nomor WhatsApp<input name="phone" type="tel" required minLength="7" maxLength="20" placeholder="0812…" /></label>
        <label>Email (opsional)<input name="email" type="email" maxLength="160" /></label>
        <label>Nama siswa<input name="student_name" maxLength="120" /></label>
        <label>Jenjang<input name="level_text" maxLength="60" placeholder="Kelas 8 SMP" /></label>
        <label>Mata pelajaran<input name="subjects_text" maxLength="200" /></label>
        <label>
          Sumber
          <select name="source" required defaultValue="walk_in">
            {Object.entries(SOURCE).filter(([key]) => key !== 'website').map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label>
          Cabang
          <select name="branch_id" defaultValue="">
            <option value="">Belum ditentukan</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
        <label>Catatan<textarea name="notes" rows="3" maxLength="5000" /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan Prospek'}</button>
      </form>
    </Modal>
  );
}

function LeadDetail({ lead, onClose, onSaved }) {
  const [status, setStatus] = useState(lead.status);
  const [notes, setNotes] = useState(lead.notes || '');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const body = {};
  if (status !== lead.status) body.status = status;
  if (notes.trim() !== (lead.notes || '')) body.notes = notes.trim();
  if (status === 'lost' && lead.status !== 'lost') body.lost_reason = reason.trim();

  async function submit(e) {
    e.preventDefault();
    // Konversi membuat data keluarga dan siswa serta tidak bisa dibatalkan.
    if (body.status === 'converted' && !window.confirm(`Konversi ${lead.parent_name}? Data keluarga dan siswa akan dibuat dan status tidak bisa dikembalikan.`)) return;
    setBusy(true);
    setError('');
    try {
      await api(`/api/v1/leads/${lead.id}`, { method: 'PATCH', body });
      onSaved();
      onClose();
    } catch (err) {
      // contract-service dan masterdata-service belum sepakat soal format data konversi.
      setError(body.status === 'converted' ? `Konversi gagal di server: ${err.message} Status prospek tidak berubah.` : err.message);
      setBusy(false);
    }
  }

  return (
    <Modal side title={lead.parent_name} subtitle={[lead.student_name, lead.level_text, lead.subjects_text].filter(Boolean).join(' · ')} onClose={onClose}>
      <div className="drawer-tabs">
        <button aria-current="page">Detail &amp; Catatan</button>
        <button type="button" onClick={() => toast()}>Jadwal Trial</button>
        <button type="button" onClick={() => toast()}>Evaluasi Trial</button>
      </div>
      <dl>
        <dt>WhatsApp</dt><dd className="mono">{lead.phone}</dd>
        <dt>Email</dt><dd>{lead.email || '—'}</dd>
        <dt>Sumber</dt><dd>{SOURCE[lead.source] || lead.source}</dd>
        {lead.lost_reason && <><dt>Alasan batal</dt><dd>{lead.lost_reason}</dd></>}
      </dl>
      <form onSubmit={submit}>
        <label>
          Status prospek
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            {[lead.status, ...(NEXT[lead.status] || [])].map((key) => <option key={key} value={key}>{STATUS[key]}</option>)}
          </select>
        </label>
        {body.status === 'lost' && <label>Alasan batal<textarea required rows="2" maxLength="5000" value={reason} onChange={(e) => setReason(e.target.value)} /></label>}
        <label>Catatan<textarea rows="5" maxLength="5000" value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy || Object.keys(body).length === 0}>{busy ? 'Menyimpan…' : 'Simpan Perubahan'}</button>
      </form>
    </Modal>
  );
}
