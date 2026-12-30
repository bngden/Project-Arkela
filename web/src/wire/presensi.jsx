import { badge, bind, byText, fill, pick, listOf, setOptions, setText, tanggal, waktu } from './dom.jsx';
import { directory, emptyRow, jam, MODE, SESI } from './data.jsx';

// Tanggal yang dipilih bertahan saat layar dimuat ulang.
let pickedDate = '';

export default async function wirePresensi(doc, { api, form, toast, reload }) {
  const query = new URLSearchParams({ limit: '100', ...(pickedDate && { date: pickedDate }) });
  const [dir, monitor, branches] = await Promise.all([
    directory(api), api(`/api/v1/attendances/monitor?${query}`), api('/api/v1/branches?limit=100').then(listOf),
  ]);
  const rows = listOf(monitor);
  const anomaly = (r) => [...(r.check_in_anomaly_flags || []), ...(r.check_out_anomaly_flags || [])];

  const summary = doc.querySelector('section[aria-label="Ringkasan Presensi Hari Ini"]');
  const numbers = [...summary.querySelectorAll('p, span')].filter((p) => !p.children.length && /^\s*\d+\s*$/.test(p.textContent));
  [rows.length, rows.filter((r) => r.check_in_id && !anomaly(r).length).length,
    rows.filter((r) => anomaly(r).length && r.status !== 'disputed').length, rows.filter((r) => r.status === 'disputed').length]
    .forEach((n, i) => setText(numbers[i], n));
  setText(byText(doc, 'span', 'terbaru'), `${rows.length} sesi`);

  const tbody = pick(doc, '#attendance-table-body', 'section[aria-label="Tabel Presensi Sesi"] tbody');
  const template = tbody.querySelector('tr').cloneNode(true);
  template.removeAttribute('onclick');
  const aside = pick(doc, 'aside[aria-label="Detail Verifikasi Presensi"]', 'aside[aria-label="Validasi Anomali Presensi"]');
  const approve = byText(aside, 'button', 'Setujui');
  const reject = byText(aside, 'button', 'Tolak');
  const noteField = aside.querySelector('#reviewer-note, #verify-note');
  noteField.value = '';
  let selected;

  const photo = byText(aside, 'span', 'Foto Check-in')?.parentElement;

  async function show(row) {
    selected = row;
    const detail = await api(`/api/v1/attendances/${row.session_id}`);
    if (selected !== row) return;
    const checkIn = detail.attendances.find((a) => a.type === 'check_in');
    const code = dir.contract(row.contract_id)?.code || 'Sesi';
    setText(doc.querySelector('#detail-header-sub'), `${code} · ${dir.tutor(row.tutor_id)}`);
    badge(pick(doc, '#detail-flag-badge', '#detail-flag'), anomaly(row).join(', ') || 'Tanpa anomali', anomaly(row).length ? 'warning' : 'success');
    setText(doc.querySelector('#detail-coords'), checkIn ? `${Number(checkIn.lat).toFixed(4)}, ${Number(checkIn.lng).toFixed(4)}` : 'Belum check-in');
    setText(doc.querySelector('#detail-accuracy'), checkIn ? `Akurasi ±${Math.round(checkIn.accuracy_m)} m` : '—');
    setText(doc.querySelector('#detail-devicetime'), checkIn ? waktu(checkIn.device_time) : '—');
    setText(doc.querySelector('#detail-checkout'), row.checked_out_at ? waktu(row.checked_out_at) : 'Belum');
    setText(doc.querySelector('#detail-reason'), checkIn?.reason || '—');
    if (photo) {
      photo.replaceChildren();
      if (checkIn?.selfie_url) {
        const img = doc.createElement('img');
        img.src = checkIn.selfie_url;
        img.alt = 'Swafoto check-in';
        img.className = 'w-full rounded-md';
        photo.append(img);
      } else {
        photo.textContent = 'Belum ada swafoto.';
      }
    }
    // Desain Admin tidak memberi id pada isi panel, jadi bloknya disusun dari data.
    if (!doc.querySelector('#detail-coords')) {
      const [header, evidence, list] = aside.children;
      header.lastElementChild.style.display = 'none';
      const line = (text) => Object.assign(doc.createElement('p'), { textContent: text });
      evidence.replaceChildren(
        line(checkIn ? `${Number(checkIn.lat).toFixed(4)}, ${Number(checkIn.lng).toFixed(4)} · ±${Math.round(checkIn.accuracy_m)} m` : 'Belum check-in'),
        checkIn?.selfie_url ? Object.assign(doc.createElement('img'), { src: checkIn.selfie_url, alt: 'Swafoto check-in', className: 'w-full rounded-md' }) : line('Belum ada swafoto.'),
      );
      const values = [checkIn ? waktu(checkIn.device_time) : '—', row.checked_out_at ? waktu(row.checked_out_at) : 'Belum', checkIn?.reason || '—'];
      list.querySelectorAll('dd').forEach((dd, i) => { dd.textContent = values[i]; });
    }
    // Server hanya menerima tinjauan untuk presensi beranomali yang sudah dilaporkan atau disengketakan.
    approve.disabled = !(anomaly(row).length && row.status === 'disputed');
    reject.disabled = !(anomaly(row).length && row.status === 'reported');
  }

  const toRow = (r) => {
    const tr = template.cloneNode(true);
    tr.setAttribute('data-wired', '');
    const cells = tr.querySelectorAll('td');
    const contract = dir.contract(r.contract_id);
    const students = dir.students(contract && dir.family(contract.family_id)?.students?.map((st) => st.id));
    fill(cells[0], `${jam(r.starts_at)} · ${contract?.code || ''}`, students);
    fill(cells[1], dir.tutor(r.tutor_id));
    fill(cells[2], MODE[r.mode] || r.mode);
    fill(cells[3], r.check_in_distance_m === null ? '—' : `${Math.round(r.check_in_distance_m)} m`);
    fill(cells[4], anomaly(r).join(', ') || '—');
    badge(cells[5].querySelector('span'), ...(SESI[r.status] || [r.status]));
    tr.onclick = () => show(r).catch((err) => toast(err.message));
    return tr;
  };

  const dateButton = (byText(doc, 'button', 'Hari Ini') || byText(doc, 'span', '28 Des 2026')?.parentElement);
  setText(dateButton, `📅 ${tanggal(`${monitor.date}T12:00:00`)}`);
  bind(dateButton, () => form({
    title: 'Pilih tanggal presensi',
    submit: 'Tampilkan',
    fields: [{ name: 'date', label: 'Tanggal', type: 'date', required: true, value: monitor.date }],
    onSubmit: async (v) => { pickedDate = v.date; reload(); },
  }));
  const branchSelect = doc.querySelector('#filter-branch') || doc.querySelector('select');
  setOptions(branchSelect, [['', 'Semua Cabang'], ...branches.map((b) => [b.id, b.name])]);
  const onlyButton = byText(doc, 'button', 'Hanya Anomali');
  let onlyAnomaly = false;

  function render() {
    const inBranch = rows.filter((r) => !branchSelect.value || r.branch_id === branchSelect.value);
    const q = doc.querySelector('#search-input')?.value.trim().toLowerCase() || '';
    const shown = inBranch.filter((r) => (!onlyAnomaly || anomaly(r).length)
      && (!q || `${dir.tutor(r.tutor_id)} ${dir.students(dir.family(dir.contract(r.contract_id)?.family_id)?.students?.map((st) => st.id))}`.toLowerCase().includes(q)));
    setText(onlyButton, `⚠ ${onlyAnomaly ? 'Tampilkan Semua' : `Hanya Anomali (${inBranch.filter((r) => anomaly(r).length).length})`}`);
    aside.style.display = shown.length ? '' : 'none';
    if (!shown.length) return emptyRow(tbody, 6, rows.length ? 'Tidak ada sesi yang cocok.' : 'Belum ada sesi pada tanggal ini.');
    tbody.replaceChildren(...shown.map(toRow));
    return tbody.querySelector('tr').click();
  }
  setText(doc.querySelector('#tab-live span:not(.material-symbols-outlined)'), `Live & Anomali (${rows.filter((r) => anomaly(r).length).length})`);
  const search = doc.querySelector('#search-input');
  if (search) {
    search.setAttribute('data-wired', '');
    search.oninput = () => render();
  }
  const journal = doc.querySelector('#journal-view tbody');
  if (journal) await wireJournalTab(doc, journal, api, dir);
  bind(onlyButton, () => { onlyAnomaly = !onlyAnomaly; render(); });
  branchSelect.onchange = render;
  render();

  const review = async (decision) => {
    const note = noteField.value.trim();
    if (decision === 'rejected' && !note) return toast('Isi catatan verifikasi sebagai alasan penolakan.');
    try {
      await api(`/api/v1/attendances/${selected.session_id}/review`, { method: 'POST', body: { decision, ...(note && { note }) } });
      toast(decision === 'approved' ? 'Presensi disetujui.' : 'Presensi ditolak.');
      reload();
    } catch (err) {
      toast(err.message);
    }
    return undefined;
  };
  bind(approve, () => review('approved'));
  bind(reject, () => review('rejected'));
}

async function wireJournalTab(doc, tbody, api, dir) {
  const [reports, subjects] = await Promise.all(['/api/v1/attendances/reports?limit=100&score_below=5', '/api/v1/subjects'].map((p) => api(p).then(listOf)));
  const template = tbody.querySelector('tr').cloneNode(true);
  const low = reports.filter((r) => r.understanding_score !== null && r.understanding_score < 3);
  const count = doc.querySelector('#tab-journal span:last-child');
  setText(count, `${low.length} Skor < 3`);
  const button = byText(doc, 'button', 'Filter Cepat');
  let onlyLow = false;
  const render = () => {
    const shown = onlyLow ? low : reports;
    setText(button, onlyLow ? 'Tampilkan Semua' : `Filter Cepat: Skor < 3 (${low.length})`);
    if (!shown.length) return emptyRow(tbody, 5, 'Belum ada jurnal.');
    return tbody.replaceChildren(...shown.map((r) => {
      const tr = template.cloneNode(true);
      const cells = tr.querySelectorAll('td');
      const subject = subjects.find((s) => s.id === r.subject_id)?.name || 'Tanpa mapel';
      fill(cells[0], `${dir.students([r.student_id])} · ${subject}`, dir.tutor(r.tutor_id));
      fill(cells[1], r.material_notes || '—');
      fill(cells[2], { present: 'Hadir', sick: 'Sakit', permitted: 'Izin', absent: 'Alpa' }[r.attendance] || r.attendance);
      fill(cells[3], r.understanding_score === null ? '—' : `${r.understanding_score} / 5`);
      fill(cells[4], r.exercise_score === null ? '—' : String(Number(r.exercise_score)));
      return tr;
    }));
  };
  bind(button, () => { onlyLow = !onlyLow; render(); });
  render();
}
