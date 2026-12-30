// Sel tabel: "#Aktif" = chip status, "`JKS-01" = huruf mono, "A\nB" = baris utama + keterangan.
const TONES = [
  [/aktif|active|selesai|approved|paid|lunas|terisi|filled|transferred|hadir/i, 'success'],
  [/pending|menunggu|draft|trial|tentatif|reschedul|past_due/i, 'warning'],
  [/reject|batal|cancel|disputed|overdue|suspend|blocked|failed|on_hold/i, 'danger'],
  [/open|scheduled|issued|ongoing|new|baru/i, 'info'],
];
const toneOf = (s) => (/inactive|nonaktif/i.test(s) ? 'neutral' : (TONES.find(([re]) => re.test(s)) || [null, 'neutral'])[1]);

export default function Cell({ v }) {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v !== 'string') return v;
  if (v.startsWith('#')) return <span className={`chip ${toneOf(v.slice(1))}`}>{v.slice(1)}</span>;
  if (v.startsWith('`')) return <span className="mono">{v.slice(1)}</span>;
  const [first, ...rest] = v.split('\n');
  if (!rest.length) return first;
  return <><b><Cell v={first} /></b>{rest.map((line) => <span key={line} className="sub-line">{line}</span>)}</>;
}
