import { useEffect, useState } from 'react';
import Modal from './Modal.jsx';

/*
 * Formulir aksi untuk layar desain.
 * spec = { title, note, submit: 'Label', fields: [{ name, label, type, options, required, value, show }], onSubmit(values) }
 * type: text | number | date | time | textarea | select | checks | checkbox | file. options boleh fungsi async (values) => [[value,label]].
 */
function Field({ field, values, set }) {
  const [options, setOptions] = useState([]);
  const source = field.options;
  const key = field.dependsOn ? values[field.dependsOn] : '';
  useEffect(() => {
    if (!source) return undefined;
    let alive = true;
    Promise.resolve(typeof source === 'function' ? source(values) : source).then((list) => {
      if (!alive) return;
      setOptions(list);
      if (field.type === 'select' && !list.some(([v]) => v === values[field.name])) set(field.name, list[0]?.[0] ?? '');
      if (field.type === 'checks') set(field.name, list.length === 1 ? [list[0][0]] : []);
    }).catch(() => alive && setOptions([]));
    return () => { alive = false; };
    // Opsi hanya dimuat ulang saat field acuannya berubah.
  }, [source, key]);

  const value = values[field.name] ?? '';
  const common = { id: `f-${field.name}`, required: field.required, value, onChange: (e) => set(field.name, e.target.value) };
  if (field.type === 'checks') {
    const picked = values[field.name] || [];
    return (
      <fieldset>
        <legend>{field.label}</legend>
        {options.map(([v, label]) => (
          <label key={v} className="check"><input type="checkbox" checked={picked.includes(v)} onChange={() => set(field.name, picked.includes(v) ? picked.filter((x) => x !== v) : [...picked, v])} />{label}</label>
        ))}
        {!options.length && <span className="muted">Belum ada pilihan.</span>}
      </fieldset>
    );
  }
  if (field.type === 'file') {
    return <label htmlFor={`f-${field.name}`}>{field.label}<input type="file" id={`f-${field.name}`} accept={field.accept} required={field.required} onChange={(e) => set(field.name, e.target.files[0])} /></label>;
  }
  if (field.type === 'checkbox') {
    return <label className="check"><input type="checkbox" checked={Boolean(values[field.name])} onChange={(e) => set(field.name, e.target.checked)} />{field.label}</label>;
  }
  return (
    <label htmlFor={`f-${field.name}`}>
      {field.label}
      {field.type === 'textarea' ? <textarea rows="3" {...common} />
        : field.type === 'select' ? <select {...common}>{options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select>
          : <input type={field.type || 'text'} {...common} />}
    </label>
  );
}

export default function FormDialog({ spec, onClose }) {
  const [values, setValues] = useState(() => Object.fromEntries(spec.fields.map((f) => [f.name, f.value ?? (f.type === 'checks' ? [] : '')])));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (name, value) => setValues((v) => ({ ...v, [name]: value }));
  const visible = spec.fields.filter((f) => !f.show || f.show(values));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await spec.onSubmit(Object.fromEntries(visible.map((f) => [f.name, values[f.name]])));
      onClose();
    } catch (err) {
      const { issues: list, upstream, ...rest } = err.details || {};
      const issues = list ? list.map((i) => `${i.path}: ${i.message}`).join('; ') : Object.values(rest).filter((v) => typeof v === 'string').join('; ');
      setError(issues ? `${err.message} (${issues})` : err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title={spec.title} subtitle={spec.note} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {visible.map((f) => <Field key={f.name} field={f} values={values} set={set} />)}
        {error && <p className="error" role="alert">{error}</p>}
        <button className={`btn block ${spec.danger ? 'danger-out' : 'primary'}`} disabled={busy}>{busy ? 'Menyimpan…' : spec.submit || 'Simpan'}</button>
      </form>
    </Modal>
  );
}
