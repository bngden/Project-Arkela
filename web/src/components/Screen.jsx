import { useState } from 'react';
import { Link } from 'react-router-dom';
import Blocks, { Btn, Cell } from './Blocks.jsx';
import Icon from './Icon.jsx';
import Layout from './Layout.jsx';
import { useList } from '../lib/useList.jsx';
import { DemoBar, isLive } from '../lib/ui.jsx';
import { NAV } from '../screens/pwa.jsx';

const ROLES = { owner: ['owner'], admin: ['owner', 'admin'], platform: ['super_admin'], tentor: ['tutor'], keluarga: ['parent'], belajar: ['student'] };

// Tampilan data server: tabel + panel detail baris terpilih.
function LiveTable({ live }) {
  const list = useList(live.path);
  const [selected, setSelected] = useState(0);
  const [q, setQ] = useState('');
  const rows = list.items.map(live.row).filter((r) => !q || r.join(' ').toLowerCase().includes(q.toLowerCase()));
  const picked = rows[selected];
  return (
    <>
      <section className="card filters">
        <div className="field"><Icon name="search" /><input type="search" placeholder="Cari..." aria-label="Cari" value={q} onChange={(e) => { setQ(e.target.value); setSelected(0); }} /></div>
      </section>
      <div className="split" style={{ gridTemplateColumns: picked ? 'minmax(0,1.8fr) minmax(0,1fr)' : 'minmax(0,1fr)' }}>
        <section className="card flush">
          <div className="scroll">
            <table>
              <thead><tr>{live.cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={list.items[i]?.id || i} className={i === selected ? 'active' : ''} onClick={() => setSelected(i)}>
                    {row.map((v, j) => <td key={j}><Cell v={v} /></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {list.loading && <p className="table-foot">Memuat…</p>}
          {list.error && <p className="table-foot error" role="alert">{list.error}</p>}
          {!list.loading && !list.error && !rows.length && <p className="table-foot">{live.empty}</p>}
          {list.more && <p className="table-foot">Menampilkan 100 data pertama.</p>}
        </section>
        {picked && (
          <section className="card">
            <div className="card-head"><div><h2>Detail</h2></div></div>
            <dl className="kv">{live.cols.map((c, i) => <div key={c}><dt>{c}</dt><dd><Cell v={picked[i]} /></dd></div>)}</dl>
          </section>
        )}
      </div>
    </>
  );
}

function LiveList({ live }) {
  const list = useList(live.path);
  if (list.loading) return <p className="empty">Memuat…</p>;
  if (list.error) return <p className="empty error" role="alert">{list.error}</p>;
  if (!list.items.length) return <p className="empty">{live.empty}</p>;
  return <Blocks items={[{ t: 'list', boxed: true, items: list.items.map(live.item) }]} />;
}

export function BackOffice({ screen, variant, base }) {
  const live = Boolean(screen.live) && isLive(...ROLES[variant]);
  return (
    <Layout
      variant={variant}
      base={base}
      crumb={screen.crumb}
      title={screen.title}
      subtitle={screen.sub}
      actions={(screen.actions || []).map((a) => <Btn key={a} label={a} />)}
    >
      {screen.live ? <DemoBar live={live} /> : <DemoBar live={false} />}
      {live ? <LiveTable live={screen.live} /> : <Blocks items={screen.blocks} />}
    </Layout>
  );
}

export function Mobile({ screen, app }) {
  const live = Boolean(screen.live) && isLive(...ROLES[app]);
  const [title, sub] = screen.head;
  return (
    <div className={`phone ${app}`}>
      <header className="phone-head">
        {screen.back && <Link to={`/${app}`} aria-label="Kembali"><Icon name="arrow_back" size={22} /></Link>}
        <div>
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
        {screen.bell && <Link to={`/${app}/${screen.bell}`} aria-label="Notifikasi"><Icon name="notifications" size={22} /></Link>}
      </header>
      <main className="phone-body">
        <DemoBar live={live} />
        {live ? <LiveList live={screen.live} /> : <Blocks items={screen.blocks} />}
      </main>
      <nav className="phone-nav" aria-label="Menu utama">
        {NAV[app].map(([icon, label, path]) => (
          <Link key={label} to={`/${app}${path ? `/${path}` : ''}`} aria-current={screen.path === path ? 'page' : undefined}>
            <Icon name={icon} size={22} />{label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
