import { useState } from 'react';
import { Link } from 'react-router-dom';
import Cell from './Cell.jsx';
import Icon from './Icon.jsx';
import Layout from './Layout.jsx';
import { useList } from '../lib/useList.jsx';
import { NAV } from '../screens/nav.jsx';

// Tampilan data server: tabel + panel detail baris terpilih.
function LiveTable({ live }) {
  const list = useList(live.path);
  const [selected, setSelected] = useState(0);
  const [q, setQ] = useState('');
  const rows = list.items.map((item) => ({ id: item.id, cells: live.row(item) })).filter((r) => !q || r.cells.join(' ').toLowerCase().includes(q.toLowerCase()));
  const picked = rows[selected]?.cells;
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
                  <tr key={row.id || i} className={i === selected ? 'active' : ''} onClick={() => setSelected(i)}>
                    {row.cells.map((v, j) => <td key={j}><Cell v={v} /></td>)}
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
  return (
    <div className="rows boxed">
      {list.items.map((item, i) => {
        const [title, sub, right] = live.item(item);
        return (
          <div className="row-item" key={item.id || i}>
            <div><b><Cell v={title} /></b><span><Cell v={sub} /></span></div>
            <span className="right"><Cell v={right} /></span>
          </div>
        );
      })}
    </div>
  );
}

export function BackOffice({ live, variant, base }) {
  return (
    <Layout variant={variant} base={base} title={live.title}>
      <LiveTable live={live} />
    </Layout>
  );
}

export function Mobile({ live, app, path }) {
  return (
    <div className={`phone ${app}`}>
      <header className="phone-head"><div><h1>{live.title}</h1></div></header>
      <main className="phone-body"><LiveList live={live} /></main>
      <nav className="phone-nav" aria-label="Menu utama">
        {NAV[app].map(([icon, label, to]) => (
          <Link key={label} to={`/${app}${to ? `/${to}` : ''}`} aria-current={path === `/${app}${to ? `/${to}` : ''}` ? 'page' : undefined}>
            <Icon name={icon} size={22} />{label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
