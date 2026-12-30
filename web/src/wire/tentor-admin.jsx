import { badge, bind, byText, fill, listOf, setOptions, setText } from './dom.jsx';
import { emptyRow } from './data.jsx';
import { ubahKetersediaan } from './ketersediaan.jsx';
import { hasRole } from '../lib/ui.jsx';

const STATUS = { pending: ['Pending Verifikasi', 'warning'], approved: ['Approved', 'success'], suspended: ['Suspended', 'danger'], blocked: ['Blocked', 'danger'], archived: ['Archived', 'info'] };
const GENDER = { male: 'Laki-laki', female: 'Perempuan' };

export default async function wireTentorAdmin(doc, { api, form, toast, reload }) {
  const [tutors, subjects, levels] = await Promise.all(['/api/v1/tutors?limit=100', '/api/v1/subjects', '/api/v1/levels'].map((p) => api(p).then(listOf)));
  const nameIn = (list, id) => list.find((x) => x.id === id)?.name || '';

  const tabs = doc.querySelector('[aria-label="Filter Status Tentor"]');
  const tabList = [['', 'Semua'], ...Object.entries(STATUS).map(([v, [l]]) => [v, l])]
    .map(([value, label]) => ({ value, label, button: byText(tabs, 'button', label) })).filter((t) => t.button);
  const activeClass = tabList.find((t) => t.value === 'pending')?.button.className;
  const idleClass = tabList.find((t) => t.value === 'approved')?.button.className;
  let status = '';

  const tbody = doc.querySelector('#tutor-table-body');
  const template = tbody.querySelector('tr').cloneNode(true);
  template.removeAttribute('onclick');
  template.removeAttribute('id');
  const search = doc.querySelector('#search-input');
  search.setAttribute('data-wired', '');
  const subjectFilter = doc.querySelector('#filter-mapel');
  const genderFilter = doc.querySelector('#filter-gender');
  setOptions(subjectFilter, [['', 'Semua Mapel'], ...subjects.map((s) => [s.id, s.name])]);
  setOptions(genderFilter, [['', 'Semua Gender'], ...Object.entries(GENDER)]);
  ['#filter-jenjang', '#filter-kecamatan', '#filter-rating'].forEach((id) => { doc.querySelector(id).hidden = true; });
  const importButton = byText(doc, 'button', 'Impor Excel');
  if (importButton) importButton.hidden = true;

  const aside = doc.querySelector('aside[aria-label="Panel Verifikasi dan Kompetensi Tentor"]');
  const competencies = doc.querySelector('#drawer-competencies');
  const chip = competencies.firstElementChild.cloneNode(true);
  const availability = doc.querySelector('#drawer-availability');
  const files = byText(aside, 'h3', 'Berkas Verifikasi')?.parentElement;
  if (files && files !== aside) files.parentElement.style.display = 'none';
  let selected;

  const setStatus = (next, label, needReason) => {
    const tutor = selected;
    form({
      title: `${label}: ${tutor.full_name}`,
      submit: label,
      danger: next !== 'approved',
      fields: [{ name: 'reason', label: 'Alasan', type: 'textarea', required: needReason }],
      onSubmit: async (v) => {
        await api(`/api/v1/tutors/${tutor.id}/status`, { method: 'PATCH', body: { status: next, ...(v.reason && { reason: v.reason }) } });
        toast(`Status ${tutor.full_name} diperbarui.`);
        reload();
      },
    });
  };
  const approve = byText(aside, 'button', 'Setujui');
  const suspend = byText(aside, 'button', 'Suspend');
  const archive = byText(aside, 'button', 'Archive');
  bind(approve, () => setStatus('approved', 'Setujui', false));
  bind(suspend, () => setStatus('suspended', 'Suspend', true));
  bind(archive, () => setStatus('archived', 'Arsipkan', true));

  const saveCompetencies = (list) => api(`/api/v1/tutors/${selected.id}/competencies`, { method: 'PUT', body: { competencies: list.map((c) => ({ subject_id: c.subject_id, level_id: c.level_id })) } });
  bind(byText(aside, 'button', 'Tambah'), () => form({
    title: `Tambah kompetensi ${selected.full_name}`,
    fields: [
      { name: 'subject_id', label: 'Mata pelajaran', type: 'select', options: subjects.map((s) => [s.id, s.name]) },
      { name: 'level_id', label: 'Jenjang', type: 'select', options: levels.map((l) => [l.id, l.name]) },
    ],
    onSubmit: async (v) => {
      await saveCompetencies([...(selected.competencies || []), v]);
      toast('Kompetensi ditambahkan.');
      reload();
    },
  }));

  async function show(row) {
    const tutor = await api(`/api/v1/tutors/${row.id}`);
    selected = tutor;
    aside.style.display = '';
    setText(doc.querySelector('#drawer-avatar'), tutor.full_name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase());
    setText(doc.querySelector('#drawer-name'), tutor.full_name);
    fill(doc.querySelector('#drawer-wa'), tutor.phone);
    setText(doc.querySelector('#drawer-gender'), GENDER[tutor.gender]);
    badge(doc.querySelector('#drawer-status'), ...(STATUS[tutor.status] || [tutor.status]));
    approve.disabled = !['pending', 'suspended'].includes(tutor.status);
    suspend.disabled = tutor.status !== 'approved';
    archive.disabled = tutor.status !== 'approved';

    competencies.replaceChildren(...(tutor.competencies || []).map((c) => {
      const node = chip.cloneNode(true);
      fill(node, [nameIn(subjects, c.subject_id) || c.subject_name, nameIn(levels, c.level_id) || c.level_name].filter(Boolean).join(' — '));
      node.querySelector('button').setAttribute('aria-label', 'Hapus kompetensi');
      bind(node.querySelector('button'), async () => {
        try {
          await saveCompetencies(tutor.competencies.filter((x) => x !== c));
          toast('Kompetensi dihapus.');
          reload();
        } catch (err) {
          toast(err.message);
        }
      });
      return node;
    }));
    if (!tutor.competencies?.length) competencies.textContent = 'Belum ada kompetensi.';
    const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    const slots = tutor.availabilities || [];
    availability.textContent = slots.length
      ? slots.map((a) => `${days[a.weekday]} ${String(a.start_time).slice(0, 5)}–${String(a.end_time).slice(0, 5)}`).join(' · ')
      : 'Belum mengisi ketersediaan.';
    // Server hanya menerima perubahan dari Admin atau tentor itu sendiri.
    if (hasRole('admin')) {
      const change = Object.assign(doc.createElement('button'), { type: 'button', textContent: 'Ubah ketersediaan', className: 'mt-2 block text-indigo-arkela underline' });
      availability.append(change);
      bind(change, () => ubahKetersediaan({ api, form, toast, reload }, tutor));
    }
  }

  const toRow = (t) => {
    const tr = template.cloneNode(true);
    tr.setAttribute('data-wired', '');
    const cells = tr.querySelectorAll('td');
    fill(cells[0], t.full_name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase(), t.full_name, `${GENDER[t.gender]} · ${t.phone}`);
    fill(cells[1], 'Lihat panel');
    fill(cells[2], t.tier_id ? 'Ber-tier' : 'Belum diatur');
    fill(cells[3], t.rating ? `★ ${t.rating}` : 'Belum dinilai');
    fill(cells[4], 'Lihat panel');
    badge(cells[5].querySelector('span'), ...(STATUS[t.status] || [t.status]));
    tr.onclick = () => show(t).catch((err) => toast(err.message));
    return tr;
  };

  function render() {
    const q = search.value.trim().toLowerCase();
    const base = tutors.filter((t) => (!genderFilter.value || t.gender === genderFilter.value) && (!q || `${t.full_name} ${t.phone}`.toLowerCase().includes(q)));
    tabList.forEach((t) => {
      fill(t.button, t.label, `(${base.filter((x) => !t.value || x.status === t.value).length})`);
      t.button.className = t.value === status ? activeClass : idleClass;
    });
    const shown = base.filter((t) => !status || t.status === status);
    if (!shown.length) {
      aside.style.display = 'none';
      return emptyRow(tbody, 6, 'Tidak ada tentor.');
    }
    tbody.replaceChildren(...shown.map(toRow));
    return show(shown[0]).catch((err) => toast(err.message));
  }
  tabList.forEach((t) => bind(t.button, () => { status = t.value; render(); }));
  search.oninput = render;
  genderFilter.onchange = render;
  subjectFilter.onchange = async () => {
    // Saringan mapel dihitung server karena daftar ringkas tidak membawa kompetensi.
    const list = listOf(await api(`/api/v1/tutors?limit=100${subjectFilter.value ? `&subject_id=${subjectFilter.value}` : ''}`));
    tutors.splice(0, tutors.length, ...list);
    render();
  };

  bind(byText(doc, 'button', 'Tambah Tentor'), () => form({
    title: 'Tambah Tentor',
    note: 'Akun dibuat berstatus Pending; setujui setelah berkas diperiksa.',
    fields: [
      { name: 'full_name', label: 'Nama lengkap', required: true },
      { name: 'gender', label: 'Gender', type: 'select', options: Object.entries(GENDER) },
      { name: 'phone', label: 'Nomor WhatsApp', required: true },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'district', label: 'Kecamatan layanan' },
    ],
    onSubmit: async (v) => {
      const body = { full_name: v.full_name, gender: v.gender, phone: v.phone, ...(v.email && { email: v.email }), ...(v.district && { service_districts: [v.district] }) };
      await api('/api/v1/tutors', { method: 'POST', body });
      toast('Tentor ditambahkan.');
      reload();
    },
  }));
  render();
}
