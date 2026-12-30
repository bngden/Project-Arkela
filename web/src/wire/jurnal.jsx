import { bind, byText, listOf, setOptions, setText, waktu } from './dom.jsx';
import { directory, emptyRow } from './data.jsx';

const HADIR = { present: 'Hadir', sick: 'Sakit', permitted: 'Izin', absent: 'Alpa' };

export default async function wireJurnal(doc, { api }) {
  const [dir, reports, subjects, branches] = await Promise.all([
    directory(api), api('/api/v1/attendances/reports?limit=100&score_below=5').then(listOf), api('/api/v1/subjects').then(listOf),
    api('/api/v1/branches?limit=100').then(listOf),
  ]);
  const subject = (id) => subjects.find((s) => s.id === id)?.name || 'Tanpa mapel';
  const scored = reports.filter((r) => r.understanding_score !== null);

  const summary = doc.querySelector('section[aria-label="Ringkasan Jurnal Akademik"]');
  const numbers = [...summary.querySelectorAll('p')].filter((p) => /^\s*[\d,]+(\s*\/\s*5)?\s*$/.test(p.textContent));
  setText(numbers[0], reports.length);
  setText(numbers[1], scored.length ? `${(scored.reduce((n, r) => n + r.understanding_score, 0) / scored.length).toLocaleString('id-ID', { maximumFractionDigits: 1 })} / 5` : '—');
  setText(numbers[2], scored.filter((r) => r.understanding_score < 3).length);
  const unit = [...summary.querySelectorAll('span')].find((s) => s.textContent.trim() === 'bulan ini');
  setText(unit, 'terbaru');
  const count = [...doc.querySelectorAll('span')].find((s) => /^\s*\d+ laporan\s*$/.test(s.textContent));
  setText(count, `${reports.length} laporan`);

  // Server hanya mengembalikan skor di bawah batas yang diminta, paling tinggi 5.
  const tbody = doc.querySelector('#journal-table-body');
  tbody.closest('table').before(Object.assign(doc.createElement('p'), { textContent: 'Laporan dengan skor paham 5 atau tanpa skor belum disertakan server.', className: 'p-3 text-text-secondary' }));
  const template = tbody.querySelector('tr').cloneNode(true);
  template.removeAttribute('onclick');
  const aside = doc.querySelector('aside[aria-label="Pratinjau Laporan Sesi"]');
  // Lampiran contoh dibuang; daftar ini hanya membawa nama berkas, bukan tautan.
  aside.querySelectorAll('button').forEach((b) => b.remove());
  const attachments = byText(aside, 'span', 'Lampiran Foto') || byText(aside, 'p', 'Lampiran Foto') || byText(aside, 'h3', 'Lampiran Foto');
  if (attachments) attachments.parentElement.style.display = 'none';
  const names = (id) => dir.students([id]);

  function show(r) {
    setText(doc.querySelector('#preview-student'), names(r.student_id));
    setText(doc.querySelector('#preview-topic'), subject(r.subject_id));
    setText(doc.querySelector('#preview-tutor'), dir.tutor(r.tutor_id));
    setText(doc.querySelector('#preview-time'), waktu(r.submitted_at));
    setText(doc.querySelector('#preview-score-text'), r.understanding_score === null ? '—' : `${r.understanding_score} / 5`);
    setText(doc.querySelector('#preview-exercise'), r.exercise_score === null ? '—' : `${Number(r.exercise_score)} / 100`);
    setText(doc.querySelector('#preview-material'), r.material_notes || '—');
    setText(doc.querySelector('#preview-parent'), r.note_for_parent || '—');
    const alert = doc.querySelector('#preview-alert-badge');
    alert.hidden = !(r.understanding_score !== null && r.understanding_score < 3);
    doc.querySelectorAll('#preview-score-dots span').forEach((dot, i) => { dot.style.opacity = i < (r.understanding_score || 0) ? '1' : '0.2'; });
  }

  const toRow = (r) => {
    const tr = template.cloneNode(true);
    tr.setAttribute('data-wired', '');
    const cells = tr.querySelectorAll('td');
    const head = cells[0].querySelectorAll('span');
    setText(head[0], waktu(r.submitted_at));
    setText(head[1], '');
    setText(cells[1], names(r.student_id));
    setText(cells[2], subject(r.subject_id));
    setText(cells[3].querySelector('span'), HADIR[r.attendance] || r.attendance);
    setText(cells[4].querySelector('span'), r.understanding_score === null ? '—' : `${r.understanding_score}/5`);
    setText(cells[5].querySelector('span'), r.exercise_score === null ? '—' : Number(r.exercise_score));
    setText(cells[6], dir.tutor(r.tutor_id));
    tr.onclick = () => show(r);
    return tr;
  };

  const lowButton = byText(doc, 'button', 'Skor < 3');
  const range = byText(doc, 'button', 'Des 2026');
  if (range) range.hidden = true;
  const [branchSelect, subjectSelect] = doc.querySelectorAll('select');
  setOptions(branchSelect, [['', 'Semua Cabang'], ...branches.map((b) => [b.id, b.name])]);
  setOptions(subjectSelect, [['', 'Semua Mapel'], ...subjects.map((s) => [s.id, s.name])]);
  const search = doc.querySelector('input');
  search.setAttribute('data-wired', '');
  let onlyLow = false;

  function render() {
    const q = search.value.trim().toLowerCase();
    const shown = reports.filter((r) => (!onlyLow || (r.understanding_score !== null && r.understanding_score < 3))
      && (!branchSelect.value || r.branch_id === branchSelect.value) && (!subjectSelect.value || r.subject_id === subjectSelect.value)
      && (!q || dir.tutor(r.tutor_id).toLowerCase().includes(q)));
    setText(lowButton, onlyLow ? 'Tampilkan Semua' : `Tampilkan Skor < 3 Saja (${scored.filter((r) => r.understanding_score < 3).length})`);
    aside.style.display = shown.length ? '' : 'none';
    if (!shown.length) return emptyRow(tbody, 7, reports.length ? 'Tidak ada jurnal yang cocok.' : 'Belum ada jurnal. Jurnal muncul setelah tentor melaporkan sesi.');
    tbody.replaceChildren(...shown.map(toRow));
    return show(shown[0]);
  }
  bind(lowButton, () => { onlyLow = !onlyLow; render(); });
  [branchSelect, subjectSelect].forEach((el) => { el.onchange = render; });
  search.oninput = render;
  render();
}
