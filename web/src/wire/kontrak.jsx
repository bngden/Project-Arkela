import { badge, bind, byText, fill, HARI, listOf, pick, rupiah, setOptions, setText, tanggal, waktu } from './dom.jsx';

const STATUS = { draft: ['Draf', 'warning'], open: ['Open', 'info'], tentative: ['Tentatif', 'warning'], active: ['Aktif', 'success'], paused: ['Dijeda', 'warning'], completed: ['Selesai', 'success'], cancelled: ['Dibatalkan', 'danger'] };
const MODE = { home_visit: 'Home Visit', branch: 'Tatap Muka', online: 'Online' };
const WEEKDAYS = [['1', 'Senin'], ['2', 'Selasa'], ['3', 'Rabu'], ['4', 'Kamis'], ['5', 'Jumat'], ['6', 'Sabtu'], ['0', 'Minggu']];

const pola = (c) => (c.schedule?.length ? [c.schedule.map((s) => HARI[s.weekday]).join(' & '), `${c.schedule[0].start_time.slice(0, 5)}–${c.schedule[0].end_time.slice(0, 5)}`] : [c.schedule_preference || 'Belum diatur', '']);

export default async function wireKontrak(doc, { api, form, toast, reload }) {
  const [contracts, families, tutors, packages, branches, subjects] = await Promise.all(
    ['/api/v1/contracts?limit=100', '/api/v1/families?limit=100', '/api/v1/tutors?limit=100', '/api/v1/packages?limit=100', '/api/v1/branches?limit=100', '/api/v1/subjects']
      .map((path) => api(path).then(listOf)),
  );
  const nameOf = (list, id, key = 'name') => list.find((x) => x.id === id)?.[key];

  // Nama siswa hanya ada di detail keluarga.
  const familyDetail = new Map();
  const family = (id) => {
    if (!familyDetail.has(id)) familyDetail.set(id, api(`/api/v1/families/${id}`));
    return familyDetail.get(id);
  };

  const tbody = doc.querySelector('tbody');
  const template = tbody.querySelector('tr').cloneNode(true);
  template.removeAttribute('onclick');
  const search = pick(doc, '#search-contract', '#search-input');
  const [fStatus, fBranch, fTutor] = ['#filter-status', '#filter-branch', '#filter-tutor'].map((id) => doc.querySelector(id));
  setOptions(fStatus, [['', 'Status: Semua'], ...Object.entries(STATUS).map(([v, [l]]) => [v, l])]);
  setOptions(fBranch, [['', 'Cabang: Semua'], ...branches.map((b) => [b.id, b.name])]);
  const fMode = doc.querySelector('#filter-mode');
  if (fMode) setOptions(fMode, [['', 'Mode: Semua'], ...Object.entries(MODE)]);
  setOptions(fTutor, [['', 'Tentor: Semua'], ['none', 'Belum ditetapkan'], ...tutors.map((t) => [t.id, t.full_name])]);
  search.setAttribute('data-wired', '');

  // Pil ringkasan di atas tabel.
  const pill = (label, status) => {
    const el = [...doc.querySelectorAll('span, div')].find((n) => n.children.length && n.textContent.trim().startsWith(label) && n.textContent.length < 60);
    setText(el?.querySelector('strong') || [...(el?.querySelectorAll('span') || [])].at(-1), contracts.filter((c) => c.status === status).length);
  };
  pill('Open', 'open');
  pill('Tentatif', 'tentative');
  pill('Aktif:', 'active');
  if (byText(doc, 'span', 'Dibatalkan:')) pill('Dibatalkan:', 'cancelled');

  const aside = doc.querySelector('aside[aria-label="Detail Kontrak Terpilih"]');
  const actions = {
    publish: byText(aside, 'button', 'Publikasikan'),
    lock: byText(aside, 'button', 'Kunci Jadwal') || byText(aside, 'button', 'Konfirmasi Jadwal'),
    change: byText(aside, 'button', 'Ubah Tentor'),
    cancel: byText(aside, 'button', 'Batalkan Kontrak'),
  };
  // Owner memakai blok berjudul "Riwayat Status"; Admin memakai garis waktu ringkas setelah catatan kaki.
  const timeline = byText(aside, 'div', 'Riwayat Status') ? null : byText(aside, 'p', 'effective_from')?.nextElementSibling;
  const history = byText(aside, 'div', 'Riwayat Status');
  let selected = null;

  async function showDetail(contract) {
    selected = contract;
    aside.style.visibility = '';
    const [detail, fam] = await Promise.all([api(`/api/v1/contracts/${contract.id}`), family(contract.family_id).catch(() => null)]);
    if (selected !== contract) return;
    const [days, hours] = pola(detail);
    setText(doc.querySelector('#detail-code'), detail.code);
    badge(pick(doc, '#detail-status', '#detail-status-pill'), ...(STATUS[detail.status] || [detail.status]));
    setText(doc.querySelector('#detail-branch'), nameOf(branches, detail.branch_id));
    setText(doc.querySelector('#detail-student'), fam?.students?.filter((s) => detail.student_ids.includes(s.id)).map((s) => s.full_name).join(', ') || fam?.name);
    setText(doc.querySelector('#detail-package'), `${nameOf(packages, detail.package_id)} · ${MODE[detail.mode] || detail.mode}`);
    setText(doc.querySelector('#detail-mode'), `${MODE[detail.mode] || detail.mode} · ${detail.schedule_type === 'fixed' ? 'Tetap' : 'Tentatif'}`);
    setText(doc.querySelector('#detail-schedule'), `${days} ${hours} (mulai ${tanggal(detail.start_date)})`);
    setText(pick(doc, '#detail-price', '#detail-rate'), rupiah(detail.price_per_session));

    const closed = ['cancelled', 'completed'].includes(detail.status);
    actions.publish.hidden = closed || Boolean(detail.tutor_id);
    actions.lock.hidden = closed || detail.status !== 'tentative';
    actions.change.hidden = closed;
    actions.cancel.hidden = closed;

    const items = detail.status_history?.length ? detail.status_history : [{ changed_at: detail.created_at, to_status: detail.status }];
    const describe = (h) => `Status ${STATUS[h.to_status || h.status]?.[0] || h.to_status || h.status}${h.reason ? ` · ${h.reason}` : ''}`;
    if (!history) {
      setText(timeline?.querySelector('p'), items.map((h) => `${waktu(h.changed_at)} · ${describe(h)}`).join(' | '));
      return;
    }
    const entry = history.querySelector('div').cloneNode(true);
    history.querySelectorAll(':scope > div').forEach((n) => n.remove());
    for (const h of items) {
      const node = entry.cloneNode(true);
      setText(node.querySelector('span.font-mono'), waktu(h.changed_at));
      setText(node.querySelector('p'), describe(h));
      history.append(node);
    }
  }

  function render() {
    const q = search.value.trim().toLowerCase();
    const rows = contracts.filter((c) => (!fStatus.value || c.status === fStatus.value)
      && (!fBranch.value || c.branch_id === fBranch.value)
      && (!fMode?.value || c.mode === fMode.value)
      && (!fTutor.value || (fTutor.value === 'none' ? !c.tutor_id : c.tutor_id === fTutor.value))
      && (!q || `${c.code} ${nameOf(families, c.family_id)}`.toLowerCase().includes(q)));
    tbody.replaceChildren(...rows.map((c) => {
      const tr = template.cloneNode(true);
      tr.setAttribute('data-wired', '');
      const cells = tr.querySelectorAll('td');
      const [days, hours] = pola(c);
      fill(cells[0], c.code);
      fill(cells[1], nameOf(families, c.family_id), 'Keluarga');
      family(c.family_id).then((fam) => fill(cells[1], fam.students?.map((st) => st.full_name).join(', ') || fam.name, nameOf(families, c.family_id))).catch(() => {});
      fill(cells[2], nameOf(packages, c.package_id), `${c.quota_total} sesi`);
      fill(cells[3], MODE[c.mode] || c.mode);
      fill(cells[4], nameOf(tutors, c.tutor_id, 'full_name') || 'Belum ditetapkan');
      fill(cells[5], days, hours);
      badge(cells[6].querySelector('span'), ...(STATUS[c.status] || [c.status]));
      tr.onclick = () => {
        tbody.querySelectorAll('tr').forEach((row) => row.classList.remove('bg-primary-tint/50'));
        tr.classList.add('bg-primary-tint/50');
        showDetail(c).catch((err) => toast(err.message));
      };
      tr.classList.remove('bg-primary-tint/50');
      return tr;
    }));
    if (!rows.length) {
      const tr = doc.createElement('tr');
      const td = doc.createElement('td');
      td.colSpan = 7;
      td.className = 'py-6 px-3 text-center text-text-secondary';
      td.textContent = contracts.length ? 'Tidak ada kontrak yang cocok.' : 'Belum ada kontrak.';
      tr.append(td);
      tbody.append(tr);
      aside.style.visibility = 'hidden';
    } else {
      tbody.querySelector('tr').click();
    }
  }
  search.oninput = render;
  [fStatus, fBranch, fTutor, fMode].filter(Boolean).forEach((el) => { el.onchange = render; });

  const done = (message) => { toast(message); reload(); };

  bind(actions.publish, async () => {
    try {
      await api(`/api/v1/contracts/${selected.id}/job-order`, { method: 'POST' });
      done('Kontrak dipublikasikan ke Bursa Order.');
    } catch (err) {
      toast(err.message);
    }
  });
  bind(actions.lock, () => form({
    title: `Kunci jadwal ${selected.code}`,
    note: 'Sesi dibangkitkan dari pola jadwal kontrak.',
    submit: 'Kunci & Bangkitkan Sesi',
    fields: [
      { name: 'weekdays', label: 'Hari (kosongkan untuk memakai pola kontrak)', type: 'checks', options: WEEKDAYS },
      { name: 'start_time', label: 'Jam mulai', type: 'time' },
      { name: 'end_time', label: 'Jam selesai', type: 'time' },
    ],
    onSubmit: async (v) => {
      const body = v.weekdays.length ? { schedule: v.weekdays.map((d) => ({ weekday: Number(d), start_time: v.start_time, end_time: v.end_time })) } : {};
      await api(`/api/v1/contracts/${selected.id}/schedule/confirm`, { method: 'POST', body, idempotent: true });
      done('Jadwal dikunci.');
    },
  }));
  bind(actions.change, () => form({
    title: `Ubah tentor / harga ${selected.code}`,
    note: selected.status === 'open' ? 'Tentor untuk kontrak yang masih Open ditunjuk lewat menu Bursa Order.' : 'Hanya memengaruhi sesi mendatang.',
    fields: [
      selected.status !== 'open' && { name: 'tutor_id', label: 'Tentor', type: 'select', options: [['', 'Tidak diubah'], ...tutors.filter((t) => t.status === 'approved').map((t) => [t.id, t.full_name])] },
      { name: 'effective_from', label: 'Berlaku mulai', type: 'date', show: (v) => Boolean(v.tutor_id), required: true },
      { name: 'price', label: 'Harga per sesi baru (Rp)', type: 'number' },
      { name: 'reason', label: 'Alasan (wajib)', type: 'textarea', required: true },
    ].filter(Boolean),
    onSubmit: async (v) => {
      const body = { reason: v.reason, ...(v.tutor_id && { tutor_id: v.tutor_id, effective_from: v.effective_from }), ...(v.price && { price_per_session: Number(v.price) }) };
      await api(`/api/v1/contracts/${selected.id}`, { method: 'PATCH', body });
      done('Kontrak diperbarui.');
    },
  }));
  bind(actions.cancel, () => form({
    title: `Batalkan kontrak ${selected.code}?`,
    note: 'Kontrak yang dibatalkan tidak dapat diaktifkan lagi.',
    submit: 'Batalkan Kontrak',
    danger: true,
    fields: [{ name: 'reason', label: 'Alasan pembatalan', type: 'textarea', required: true }],
    onSubmit: async (v) => {
      await api(`/api/v1/contracts/${selected.id}/cancel`, { method: 'POST', body: { reason: v.reason } });
      done('Kontrak dibatalkan.');
    },
  }));

  bind(byText(doc, 'button', 'Buat Kontrak'), () => form({
    title: 'Buat Kontrak Kelas',
    submit: 'Buat Kontrak',
    fields: [
      { name: 'branch_id', label: 'Cabang', type: 'select', required: true, options: branches.filter((b) => b.is_active).map((b) => [b.id, b.name]) },
      { name: 'family_id', label: 'Keluarga', type: 'select', required: true, options: families.map((f) => [f.id, `${f.name} · ${f.primary_phone}`]) },
      { name: 'student_ids', label: 'Siswa', type: 'checks', dependsOn: 'family_id', options: async (v) => (v.family_id ? (await family(v.family_id)).students.map((s) => [s.id, s.full_name]) : []) },
      { name: 'package_id', label: 'Paket', type: 'select', required: true, options: packages.filter((p) => p.is_active).map((p) => [p.id, `${p.name} · ${rupiah(p.price_per_session)}`]) },
      { name: 'subject_ids', label: 'Mata pelajaran', type: 'checks', options: subjects.map((s) => [s.id, s.level_name ? `${s.name} (${s.level_name})` : s.name]) },
      { name: 'mode', label: 'Mode (mengikuti paket)', type: 'select', dependsOn: 'package_id', options: (v) => { const mode = packages.find((p) => p.id === v.package_id)?.mode; return mode ? [[mode, MODE[mode]]] : []; } },
      { name: 'meeting_url', label: 'Tautan pertemuan', type: 'url', required: true, show: (v) => v.mode === 'online' },
      { name: 'family_address_id', label: 'Alamat keluarga (bila kosong, tambahkan dulu di layar Keluarga)', type: 'select', required: true, dependsOn: 'family_id', show: (v) => v.mode === 'home_visit', options: async (v) => (v.family_id ? (await family(v.family_id)).addresses.map((a) => [a.id, `${a.label} · ${a.address_text}`]) : []) },
      { name: 'room_id', label: 'Ruangan', type: 'select', required: true, dependsOn: 'branch_id', show: (v) => v.mode === 'branch', options: async (v) => ((await api('/api/v1/branches?limit=100').then(listOf)).find((b) => b.id === v.branch_id)?.rooms || []).map((r) => [r.id, r.name]) },
      { name: 'weekdays', label: 'Hari belajar', type: 'checks', options: WEEKDAYS },
      { name: 'start_time', label: 'Jam mulai', type: 'time', required: true, value: '16:00' },
      { name: 'end_time', label: 'Jam selesai', type: 'time', required: true, value: '17:30' },
      { name: 'tentative', label: 'Jadwal masih tentatif', type: 'checkbox' },
      { name: 'start_date', label: 'Mulai tanggal', type: 'date', required: true, value: new Date().toLocaleDateString('en-CA') },
    ],
    onSubmit: async (v) => {
      const body = {
        branch_id: v.branch_id, family_id: v.family_id, student_ids: v.student_ids, package_id: v.package_id, subject_ids: v.subject_ids,
        mode: v.mode, schedule_type: v.tentative ? 'tentative' : 'fixed', start_date: v.start_date,
        schedule: v.weekdays.map((d) => ({ weekday: Number(d), start_time: v.start_time, end_time: v.end_time })),
        ...(v.mode === 'online' && { meeting_url: v.meeting_url }),
        ...(v.mode === 'home_visit' && { family_address_id: v.family_address_id }),
        ...(v.mode === 'branch' && { room_id: v.room_id }),
      };
      await api('/api/v1/contracts', { method: 'POST', body, idempotent: true });
      done('Kontrak dibuat.');
    },
  }));

  render();
}
