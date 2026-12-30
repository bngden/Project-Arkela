import { bind, byText, fill, listOf, NEXT, setOptions, setText, waktu, rupiah, tanggal } from './dom.jsx';
import { emptyRow } from './data.jsx';
import { hasRole } from '../lib/ui.jsx';

const SOURCE = { website: 'Website', instagram: 'Instagram', facebook_ads: 'Facebook Ads', referral: 'Referral', walk_in: 'Walk In', other: 'Lainnya' };
const STATUS = { new: 'Baru', contacted: 'Dihubungi', trial: 'Trial', negotiation: 'Negosiasi', converted: 'Konversi', lost: 'Gugur' };
// Desain punya empat kolom; negosiasi ditampilkan di kolom trial.
const COLUMNS = [['Baru', ['new']], ['Dihubungi', ['contacted']], ['Trial Dijadwalkan', ['trial', 'negotiation']], ['Konversi', ['converted']]];

export default async function wireProspekAdmin(doc, { api, form, toast, reload }) {
  const [leads, branches] = await Promise.all(['/api/v1/leads?limit=100', '/api/v1/branches?limit=100'].map((p) => api(p).then(listOf)));
  const branch = (id) => branches.find((b) => b.id === id)?.code || 'Tanpa cabang';
  const kanban = doc.querySelector('#kanban-view');
  const template = kanban.querySelector('article').cloneNode(true);
  template.removeAttribute('onclick');

  const columns = COLUMNS.map(([title, statuses]) => {
    const heading = [...kanban.querySelectorAll('h2')].find((h) => h.textContent.trim().startsWith(title));
    let column = heading;
    while (column.parentElement !== kanban && !column.querySelector('article')) column = column.parentElement;
    const host = column.querySelector('article')?.parentElement || column;
    const count = [...column.querySelectorAll('span')].find((s) => /^\s*\d+\s*$/.test(s.textContent));
    return { statuses, host, count };
  });

  const change = (lead) => (!NEXT.lead[lead.status].length ? toast(`Prospek ${STATUS[lead.status].toLowerCase()} tidak bisa diubah lagi.`) : form({
    title: `${lead.parent_name} · ${lead.phone}`,
    note: `Status sekarang: ${STATUS[lead.status]}`,
    fields: [
      { name: 'status', label: 'Status baru', type: 'select', options: NEXT.lead[lead.status].map((v) => [v, STATUS[v]]) },
      { name: 'lost_reason', label: 'Alasan gugur', type: 'textarea', required: true, show: (v) => v.status === 'lost' },
      { name: 'notes', label: 'Catatan', type: 'textarea', value: lead.notes || '' },
    ],
    onSubmit: async (v) => {
      await api(`/api/v1/leads/${lead.id}`, { method: 'PATCH', body: { status: v.status, notes: v.notes || null, ...(v.lost_reason && { lost_reason: v.lost_reason }) } });
      toast('Prospek diperbarui.');
      reload();
    },
  }));

  // Panel detail contoh dari desain ditutup; perubahan status memakai formulir.
  let drawer = byText(doc, 'p', 'Detail Prospek');
  while (drawer?.parentElement && !['ASIDE', 'DIALOG'].includes(drawer.tagName) && !/fixed/.test(drawer.className)) drawer = drawer.parentElement;
  if (drawer) drawer.style.display = 'none';

  const search = doc.querySelector('#search-input');
  search.setAttribute('data-wired', '');
  const [fSource, fStatus, fBranch] = ['#filter-source', '#filter-status', '#filter-branch'].map((id) => doc.querySelector(id));
  setOptions(fSource, [['', 'Semua Sumber'], ...Object.entries(SOURCE)]);
  setOptions(fStatus, [['', 'Semua Status'], ...Object.entries(STATUS)]);
  setOptions(fBranch, [['', 'Semua Cabang'], ...branches.map((b) => [b.id, b.name])]);

  function render() {
    const q = search.value.trim().toLowerCase();
    const shown = leads.filter((l) => (!fSource.value || l.source === fSource.value) && (!fStatus.value || l.status === fStatus.value)
      && (!fBranch.value || l.branch_id === fBranch.value) && (!q || `${l.parent_name} ${l.student_name || ''} ${l.phone}`.toLowerCase().includes(q)));
    for (const column of columns) {
      const items = shown.filter((l) => column.statuses.includes(l.status));
      setText(column.count, items.length);
      column.host.querySelectorAll('article').forEach((a) => a.remove());
      column.host.append(...items.map((l) => {
        const card = template.cloneNode(true);
        card.setAttribute('data-wired', '');
        fill(card, l.parent_name, [l.student_name, l.level_text].filter(Boolean).join(', ') || 'Siswa belum diisi', branch(l.branch_id),
          SOURCE[l.source] || l.source, l.subjects_text || STATUS[l.status], l.notes || ' ', waktu(l.created_at), 'Ubah Status');
        const button = card.querySelector('button');
        if (button) bind(button, () => change(l));
        else card.onclick = () => change(l);
        return card;
      }));
    }
  }
  search.oninput = render;
  [fSource, fStatus, fBranch].forEach((el) => { el.onchange = render; });

  bind(byText(doc, 'button', 'Tambah Prospek'), () => form({
    title: 'Tambah Prospek Manual',
    fields: [
      { name: 'parent_name', label: 'Nama orang tua', required: true },
      { name: 'phone', label: 'Nomor WhatsApp', required: true },
      { name: 'source', label: 'Sumber', type: 'select', options: Object.entries(SOURCE).filter(([v]) => v !== 'website') },
      { name: 'student_name', label: 'Nama siswa' },
      { name: 'level_text', label: 'Jenjang / kelas' },
      { name: 'subjects_text', label: 'Mata pelajaran' },
      { name: 'branch_id', label: 'Cabang', type: 'select', options: [['', 'Belum ditentukan'], ...branches.filter((b) => b.is_active).map((b) => [b.id, b.name])] },
      { name: 'notes', label: 'Catatan', type: 'textarea' },
    ],
    onSubmit: async (v) => {
      await api('/api/v1/leads', { method: 'POST', body: Object.fromEntries(Object.entries(v).filter(([, value]) => value !== '')) });
      toast('Prospek ditambahkan.');
      reload();
    },
  }));

  const panelButton = byText(doc, 'button', 'Panel Detail');
  if (panelButton) panelButton.hidden = true;

  const items = listOf(await api('/api/v1/trials'));
  const trials = doc.querySelector('#trial-view tbody');
  if (!items.length) emptyRow(trials, 6, 'Belum ada sesi trial.');
  else {
    trials.replaceChildren(...items.map((t) => {
      const row = doc.createElement('tr');
      [t.code, [t.parent_name, t.student_name].filter(Boolean).join(' · ') || '—', t.subjects_text || '—', rupiah(t.tutor_fee_per_session),
        t.start_date ? tanggal(t.start_date) : '—', t.evaluated ? `Sudah dievaluasi (${t.initial_ability}/5)` : 'Belum dievaluasi']
        .forEach((text) => Object.assign(row.insertCell(), { textContent: text, className: 'py-3 px-4' }));
      // Server hanya menerima evaluasi dari Admin atau tentor yang ditugaskan.
      if (!t.evaluated && hasRole('admin')) {
        const button = Object.assign(doc.createElement('button'), { type: 'button', textContent: 'Isi Evaluasi', className: 'block mt-1 text-indigo-arkela underline' });
        row.lastElementChild.append(button);
        bind(button, () => form({
          title: `Evaluasi trial ${t.code}`,
          fields: [
            { name: 'initial_ability', label: 'Kemampuan awal (1–5)', type: 'number', required: true },
            { name: 'main_needs', label: 'Kebutuhan utama', type: 'textarea' },
            { name: 'follow_up_status', label: 'Tindak lanjut', type: 'select', options: [['negotiation', 'Negosiasi'], ['converted', 'Konversi'], ['lost', 'Batal']] },
            { name: 'lost_reason', label: 'Alasan batal', required: true, show: (v) => v.follow_up_status === 'lost' },
          ],
          onSubmit: async (v) => {
            await api(`/api/v1/trials/${t.id}/evaluation`, { method: 'POST', body: { initial_ability: Number(v.initial_ability), follow_up_status: v.follow_up_status, ...(v.main_needs && { main_needs: v.main_needs }), ...(v.lost_reason && { lost_reason: v.lost_reason }) } });
            toast('Evaluasi disimpan.');
            reload();
          },
        }));
      }
      return row;
    }));
  }
  doc.querySelectorAll('#tab-trial span:last-child').forEach((el) => { if (/\d/.test(el.textContent)) el.textContent = String(items.length); });
  setText(byText(doc, 'strong', 'Trial Class ('), 'Trial Class');
  setText(byText(doc, 'h2', 'Daftar Sesi Trial Class'), 'Daftar Sesi Trial Class');
  render();
}
