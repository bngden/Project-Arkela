import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import { toast } from '../lib/ui.jsx';
import { getSession, logout } from '../lib/api.jsx';

async function signOut() {
  if (getSession()) await logout();
  window.location.assign('/layar');
}

/*
 * Perender layar deklaratif. Singkatan sel tabel/teks:
 *   "#Aktif"  chip status      ">Tinjau"  tombol tautan   "`JKS-01"  huruf mono
 *   "A\nB"    baris utama + keterangan
 */
const TONES = [
  [/aktif|sukses|lunas|paid|hadir|selesai|approved|terverifikasi|sehat|aman|reported|on$|normal|transferred|terisi|lulus/i, 'success'],
  [/anomali|tentatif|pending|menunggu|draft|perlu|warning|out_of|late|izin|reschedul|issuing|trial/i, 'warning'],
  [/tolak|gagal|disputed|batal|bentrok|overdue|past|kritis|suspend|off$|habis|mock|rejected|blocked|failed|on_hold/i, 'danger'],
  [/open|terbuka|berlangsung|ongoing|terjadwal|scheduled|issued|baru|online|memproses/i, 'info'],
];
export const toneOf = (s) => (/nonaktif|tidak aktif/i.test(s) ? 'neutral' : (TONES.find(([re]) => re.test(s)) || [null, 'neutral'])[1]);

export function Cell({ v }) {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v !== 'string') return v;
  if (v.startsWith('#')) {
    const [label, tone] = v.slice(1).split('|');
    return <span className={`chip ${tone || toneOf(label)}`}>{label}</span>;
  }
  if (v.startsWith('>')) return <button type="button" className="link underline" onClick={() => toast()}>{v.slice(1)}</button>;
  if (v.startsWith('`')) return <span className="mono">{v.slice(1)}</span>;
  const [first, ...rest] = v.split('\n');
  if (!rest.length) return first;
  return <><b><Cell v={first} /></b>{rest.map((line) => <span key={line} className="sub-line"><Cell v={line} /></span>)}</>;
}

// "*Label" = tombol utama, "!Label" = bahaya, "+Label" = sukses, "~Label" = aksen jingga.
const KIND = { '*': 'primary', '!': 'danger-out', '+': 'ok', '~': 'accent' };
export function Btn({ label, block, to }) {
  const kind = KIND[label[0]];
  const text = kind ? label.slice(1) : label;
  const cls = `btn ${kind || ''} ${block ? 'block' : ''}`;
  const click = text === 'Keluar dari akun' ? signOut : () => toast();
  return to ? <Link className={cls} to={to}>{text}</Link> : <button type="button" className={cls} onClick={click}>{text}</button>;
}

export const Buttons = ({ items, block }) => (
  <div className={block ? 'btn-col' : 'btn-row'}>{items.map((l) => <Btn key={l} label={l} block={block} />)}</div>
);

function Head({ title, sub, badge, link }) {
  if (!title) return null;
  return (
    <div className="card-head">
      <div>
        <h2>{title}</h2>
        {sub && <p>{sub}</p>}
      </div>
      {badge && <Cell v={badge} />}
      {link && <button type="button" className="link" onClick={() => toast()}>{link} →</button>}
    </div>
  );
}

function Table({ b }) {
  const [active, setActive] = useState(0);
  return (
    <section className="card flush">
      <Head {...b} />
      <div className="scroll">
        <table>
          <thead><tr>{b.cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>
            {b.rows.map((row, i) => (
              <tr key={i} className={b.pick && i === active ? 'active' : ''} onClick={b.pick ? () => setActive(i) : undefined}>
                {row.map((v, j) => <td key={j}><Cell v={v} /></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {b.foot && <p className="table-foot">{b.foot}</p>}
    </section>
  );
}

function Tabs({ b }) {
  const [active, setActive] = useState(b.active || 0);
  const content = b.items[active][1];
  return (
    <>
      <div className="tabbar" role="tablist">
        {b.items.map(([label], i) => (
          <button key={label} role="tab" aria-selected={i === active} onClick={() => (b.items[i][1] ? setActive(i) : toast('Tab ini belum ada di desain.'))}>
            {label}
          </button>
        ))}
      </div>
      {content && <Blocks items={content} />}
    </>
  );
}

function Chips({ items, active = 0 }) {
  const [on, setOn] = useState(active);
  return (
    <div className="chips">
      {items.map((label, i) => <button key={label} aria-pressed={i === on} onClick={() => setOn(i)}>{label}</button>)}
    </div>
  );
}

function Chart({ b }) {
  const max = Math.max(...b.data);
  const min = b.kind === 'line' ? Math.min(...b.data) - 8 : 0;
  if (b.kind === 'donut') {
    let at = 0;
    const colors = ['#1e2a78', '#16968c', '#f26b3a', '#d6a028'];
    const total = b.data.reduce((a, c) => a + c, 0);
    const stops = b.data.map((v, i) => `${colors[i]} ${(at / total) * 100}% ${((at += v) / total) * 100}%`);
    return (
      <div className="donut-wrap">
        <div className="donut" style={{ background: `conic-gradient(${stops.join(',')})` }}><b>{total}<span>{b.center}</span></b></div>
        <ul className="donut-legend">{b.labels.map((l, i) => <li key={l}><i style={{ background: colors[i] }} />{l}<b>{b.data[i]}</b></li>)}</ul>
      </div>
    );
  }
  const W = 560;
  const H = 180;
  const step = W / b.data.length;
  const y = (v) => H - ((v - min) / (max - min || 1)) * (H - 24);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H + 20}`} role="img" aria-label={b.title || 'Grafik'}>
      {b.kind === 'line' && <polyline fill="none" stroke="#1e2a78" strokeWidth="2" points={b.data.map((v, i) => `${i * step + step / 2},${y(v)}`).join(' ')} />}
      {b.data.map((v, i) => (
        <g key={i}>
          {b.kind === 'line' ? (
            <circle cx={i * step + step / 2} cy={y(v)} r="4" fill="#fff" stroke="#1e2a78" strokeWidth="2" />
          ) : (
            <rect x={i * step + step * 0.2} y={y(v)} width={step * 0.6} height={H - y(v)} rx="3" fill="#1e2a78" opacity={0.55 + (0.45 * i) / b.data.length} />
          )}
          <text x={i * step + step / 2} y={y(v) - 8} textAnchor="middle">{v}</text>
          <text x={i * step + step / 2} y={H + 16} textAnchor="middle" className="axis">{b.labels[i]}</text>
        </g>
      ))}
    </svg>
  );
}

function Block({ b }) {
  switch (b.t) {
    case 'stats':
      return (
        <div className="stats" style={{ '--n': b.cols || b.items.length }}>
          {b.items.map(([label, value, note, tone = 'info', icon]) => (
            <article key={label} className={`card stat edge-${tone}`}>
              <div><span>{label}</span>{icon && <span className={`icon-box ${tone}`}><Icon name={icon} /></span>}</div>
              <strong>{value}</strong>
              {note && <small className={tone}>{note}</small>}
            </article>
          ))}
        </div>
      );
    case 'split':
      return (
        <div className="split" style={{ gridTemplateColumns: b.ratio || 'minmax(0,1.6fr) minmax(0,1fr)' }}>
          <div className="stack"><Blocks items={b.main} /></div>
          <div className="stack"><Blocks items={b.side} /></div>
        </div>
      );
    case 'grid':
      return <div className="grid" style={{ '--n': b.cols || b.items.length }}>{b.items.map((c, i) => <Block key={i} b={c} />)}</div>;
    case 'card':
      return <section className={`card stack ${b.tone ? `tinted ${b.tone}` : ''} ${b.accent ? 'accent-border' : ''}`}><Head {...b} /><Blocks items={b.blocks} /></section>;
    case 'table':
      return <Table b={b} />;
    case 'tabs':
      return <Tabs b={b} />;
    case 'chips':
      return <Chips {...b} />;
    case 'filters':
      return (
        <section className="card filters">
          {b.search && <div className="field"><Icon name="search" /><input type="search" placeholder={b.search} aria-label={b.search} /></div>}
          {(b.selects || []).map((s) => <select key={s} aria-label={s}><option>{s}</option></select>)}
          {b.chips && <Chips items={b.chips} active={b.active} />}
        </section>
      );
    case 'list':
      return (
        <div className={b.boxed ? 'rows boxed' : 'rows'}>
          {b.items.map(([title, sub, right, btn, icon, tone = 'info'], i) => {
            const body = (
              <>
                {icon && <span className={`icon-box ${tone}`}><Icon name={icon} /></span>}
                <div><b><Cell v={title} /></b>{sub && sub.split('\n').map((l) => <span key={l}><Cell v={l} /></span>)}</div>
                {right && <span className="right"><Cell v={right} /></span>}
                {btn && (b.links?.[i] ? <Btn label={btn} to={b.links[i]} /> : <Btn label={btn} />)}
                {b.chevron && <Icon name="chevron_right" />}
              </>
            );
            const cls = i === b.active ? 'row-item active' : 'row-item';
            return b.links?.[i] && !btn ? <Link key={i} className={cls} to={b.links[i]}>{body}</Link> : <div key={i} className={cls}>{body}</div>;
          })}
        </div>
      );
    case 'kv':
      return <dl className="kv">{b.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd><Cell v={v} /></dd></div>)}</dl>;
    case 'buttons':
      return b.links ? <div className="btn-col">{b.items.map((l, i) => <Btn key={l} label={l} block to={b.links[i]} />)}</div> : <Buttons items={b.items} block={b.block} />;
    case 'note':
      return <p className={`note ${b.tone || 'info'}`}>{b.icon && <Icon name={b.icon} />}<span>{b.text}</span></p>;
    case 'label':
      return <p className="section-label">{b.text}</p>;
    case 'text':
      return <p className={b.muted ? 'muted' : ''}>{b.text}</p>;
    case 'title':
      return <div className="screen-title"><h1>{b.text}</h1>{b.sub && <p>{b.sub}</p>}</div>;
    case 'big':
      return <div className="big"><strong>{b.value}</strong>{b.sub && <span>{b.sub}</span>}</div>;
    case 'chart':
      return <section className={b.bare ? 'stack' : 'card stack'}><Head {...b} /><Chart b={b} /></section>;
    case 'kanban':
      return (
        <div className="kanban">
          {b.cols.map(([title, status, cards]) => (
            <section key={title} className={`column ${status}`}>
              <h2>{title}<span>{cards.length}</span></h2>
              {cards.map(([name, tags, meta, note, btn]) => (
                <article key={name} className="lead-card">
                  <b>{name}</b>
                  <span className="tags">{tags.map((t) => <span key={t} className="tag info">{t}</span>)}</span>
                  <p>{meta}</p>
                  <div><p>{note}</p></div>
                  {btn && <Btn label={btn} block />}
                </article>
              ))}
            </section>
          ))}
        </div>
      );
    case 'chat':
      return (
        <div className="chat">
          {b.items.map(([who, time, text, kind], i) => (
            <div key={i} className={`bubble ${kind || ''}`}><small>{who} · {time}</small>{text}</div>
          ))}
          <div className="chat-input"><input placeholder="Tulis balasan..." aria-label="Balasan" /><Btn label="*Kirim" /></div>
        </div>
      );
    case 'form':
      return (
        <form className="form" style={{ '--n': b.cols || 1 }} onSubmit={(e) => { e.preventDefault(); toast(); }}>
          {b.fields.map(([label, value, type, options]) => (
            <label key={label} className={type === 'area' || type === 'wide' ? 'wide' : ''}>
              {label}
              {type === 'area' ? <textarea rows="3" defaultValue={value} />
                : type === 'select' ? <select defaultValue={value}>{(options || [value]).map((o) => <option key={o}>{o}</option>)}</select>
                  : <input type={type === 'password' ? 'password' : 'text'} defaultValue={value} />}
            </label>
          ))}
          {b.submit && <div className="wide"><Btn label={b.submit} block /></div>}
        </form>
      );
    case 'steps':
      return (
        <ol className="steps">
          {b.items.map((s, i) => <li key={s} className={i < b.active ? 'done' : i === b.active ? 'now' : ''}><i>{i < b.active ? '✓' : i + 1}</i>{s}</li>)}
        </ol>
      );
    case 'health':
      return <div className="health">{b.items.map(([name, meta, bad]) => <div key={name} className={bad ? 'bad' : ''}><b>{name}</b><span>{meta}</span></div>)}</div>;
    case 'map':
      return <div className="map" role="img" aria-label={b.label}><i className="ring" /><i className="pin" /><span>{b.label}</span></div>;
    case 'photo':
      return <div className="photo"><Icon name="account_circle" size={40} /><span>{b.label}</span></div>;
    case 'calendar':
      return (
        <section className="card flush scroll">
          <div className="week">
            <span />
            {b.days.map((d) => <b key={d}>{d}</b>)}
            {b.hours.map((h, r) => [
              <time key={h} className="mono">{h}</time>,
              ...b.days.map((d, c) => {
                const ev = b.events.find((e) => e[0] === c && e[1] === r);
                return <div key={d + h}>{ev && <button className={`event ${ev[3] || 'info'}`} onClick={() => toast()}><Cell v={ev[2]} /></button>}</div>;
              }),
            ])}
          </div>
        </section>
      );
    case 'dates':
      return (
        <div className="dates">
          {b.items.map(([day, n], i) => <button key={n} aria-pressed={i === 0} onClick={() => toast()}><small>{day}</small>{n}</button>)}
        </div>
      );
    case 'timeline':
      return <ul className="timeline">{b.items.map(([text, done]) => <li key={text} className={done ? 'done' : ''}>{text}</li>)}</ul>;
    case 'toggles':
      return <div className="rows boxed">{b.items.map(([label, on]) => <label key={label} className="row-item"><div><b>{label}</b></div><input type="checkbox" className="switch" defaultChecked={on} /></label>)}</div>;
    case 'pick':
      return <div className="pick">{b.label && <span>{b.label}</span>}<Chips items={b.items} active={b.active} /></div>;
    case 'stars':
      return <div className="stars">{[1, 2, 3, 4, 5].map((n) => <button key={n} aria-label={`${n} bintang`} onClick={() => toast()}><Icon name="star" size={26} /></button>)}</div>;
    case 'progress':
      return <div className="progress"><p><span>{b.label}</span><b>{b.value}</b></p><i><i className={b.tone} style={{ width: `${b.pct}%` }} /></i></div>;
    case 'otp':
      return <div className="otp">{[0, 1, 2, 3, 4, 5].map((i) => <input key={i} inputMode="numeric" maxLength="1" aria-label={`Digit ${i + 1}`} />)}</div>;
    default:
      return null;
  }
}

export default function Blocks({ items }) {
  return items.map((b, i) => <Block key={i} b={b} />);
}
