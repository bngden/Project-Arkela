import { bind, byText, fill, listOf, repeated, setText } from './dom.jsx';

export default async function wireKeluargaAdmin(doc, { api, form, toast, reload }) {
  const [families, levels, contracts] = await Promise.all(['/api/v1/families?limit=100', '/api/v1/levels', '/api/v1/contracts?limit=100'].map((p) => api(p).then(listOf)));
  const list = doc.querySelector('section[aria-label="Daftar Keluarga"]');
  const cardTemplate = list.querySelector('button').cloneNode(true);
  cardTemplate.removeAttribute('onclick');
  cardTemplate.removeAttribute('id');
  const detail = doc.querySelector('section[aria-label="Detail Keluarga dan Siswa"]');
  const addresses = repeated(detail, 'Rumah Utama', 'Rumah Nenek');
  const children = repeated(detail, 'Raka Santoso', 'Alya Santoso');
  const search = doc.querySelector('#search-input');
  search.setAttribute('data-wired', '');
  ['#filter-cabang', '#filter-jenjang', '#filter-kurikulum', '#filter-kontrak', '#filter-pdp'].forEach((id) => { doc.querySelector(id).hidden = true; });
  // Riwayat consent dan magic link belum punya endpoint untuk staf.
  [byText(detail, 'button', 'Riwayat Consent'), byText(detail, 'button', 'Magic Link')].forEach((b) => { if (b) b.hidden = true; });
  let selected;

  const done = (message) => { toast(message); reload(); };
  const studentFields = (s = {}) => [
    { name: 'full_name', label: 'Nama siswa', required: true, value: s.full_name || '' },
    { name: 'gender', label: 'Gender', type: 'select', value: s.gender || '', options: [['', 'Belum diisi'], ['male', 'Laki-laki'], ['female', 'Perempuan']] },
    { name: 'school', label: 'Sekolah', value: s.school || '' },
    { name: 'level_id', label: 'Jenjang', type: 'select', value: s.level_id || '', options: [['', 'Belum diisi'], ...levels.map((l) => [l.id, l.name])] },
    { name: 'grade', label: 'Kelas', value: s.grade || '' },
  ];
  const filled = (v) => Object.fromEntries(Object.entries(v).filter(([, value]) => value !== ''));

  bind(byText(detail, 'button', 'Tambah Alamat'), () => form({
    title: `Tambah alamat ${selected.name}`,
    fields: [
      { name: 'label', label: 'Label', value: 'Rumah', required: true },
      { name: 'address_text', label: 'Alamat lengkap', type: 'textarea', required: true },
      { name: 'district', label: 'Kecamatan' },
      { name: 'latitude', label: 'Latitude pin (opsional)' },
      { name: 'longitude', label: 'Longitude pin (opsional)' },
    ],
    onSubmit: async (v) => {
      const { latitude, longitude, ...rest } = v;
      await api(`/api/v1/families/${selected.id}/addresses`, { method: 'POST', body: { ...filled(rest), ...(latitude && longitude && { pin: { latitude: Number(latitude), longitude: Number(longitude) } }) } });
      done('Alamat ditambahkan.');
    },
  }));
  bind(byText(detail, 'button', 'Tambah Siswa'), () => form({
    title: `Tambah siswa ${selected.name}`,
    fields: studentFields(),
    onSubmit: async (v) => {
      await api('/api/v1/students', { method: 'POST', body: { family_id: selected.id, ...filled(v) } });
      done('Siswa ditambahkan.');
    },
  }));
  const add = byText(doc, 'button', 'Tambah Keluarga');
  if (add) {
    const importer = add.cloneNode(true);
    setText(importer.querySelector('span:not(.material-symbols-outlined)') || importer, 'Impor Excel');
    const icon = importer.querySelector('.material-symbols-outlined');
    if (icon) icon.textContent = 'upload_file';
    add.before(importer);
    bind(importer, () => form({
      title: 'Impor keluarga dari Excel',
      note: 'Berkas .xlsx, maks. 5 MB. Kolom wajib: nama_keluarga, telepon. Opsional: email, nama_siswa, jenjang, kelas, sekolah, tanggal_lahir, jenis_kelamin, sisa_kuota.',
      submit: 'Periksa berkas',
      fields: [{ name: 'file', label: 'Berkas XLSX', type: 'file', accept: '.xlsx', required: true }],
      onSubmit: async (v) => {
        const body = new FormData();
        body.append('type', 'families');
        body.append('file', v.file);
        const preview = await api('/api/v1/imports', { method: 'POST', body });
        // Dialog pratinjau dibuka setelah dialog unggah tertutup.
        setTimeout(() => form({
          title: 'Pratinjau impor',
          note: `${preview.valid_rows} dari ${preview.total_rows} baris valid, ${preview.failed_rows} bermasalah. ${preview.families_to_create} keluarga akan dibuat.${(preview.errors || []).slice(0, 5).map((e) => ` Baris ${e.row}: ${e.message}`).join('')}`,
          submit: 'Impor sekarang',
          fields: [],
          onSubmit: async () => {
            await api(`/api/v1/imports/${preview.id}/confirm`, { method: 'POST', body: {} });
            done('Impor berjalan; daftar terisi sebentar lagi.');
          },
        }));
      },
    }));
  }
  bind(add, () => form({
    title: 'Tambah Keluarga',
    fields: [
      { name: 'name', label: 'Nama keluarga', required: true },
      { name: 'primary_phone', label: 'Nomor WhatsApp', required: true },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'consent', label: 'Orang tua menyetujui pemrosesan data pribadi (UU PDP)', type: 'checkbox' },
    ],
    onSubmit: async (v) => {
      await api('/api/v1/families', { method: 'POST', body: filled(v) });
      done('Keluarga ditambahkan.');
    },
  }));

  async function show(row) {
    const family = await api(`/api/v1/families/${row.id}`);
    selected = family;
    setText(doc.querySelector('#detail-family-name'), family.name);
    fill(doc.querySelector('#detail-wa'), family.primary_phone);
    fill(doc.querySelector('#detail-pdp-badge'), family.consent_at ? 'UU PDP Aktif' : 'Perlu Verifikasi');
    addresses.set(family.addresses.map((a) => {
      const node = addresses.template.cloneNode(true);
      fill(node, a.label, a.point ? 'Pin Tervalidasi' : 'Belum ada pin', a.address_text, a.place_id || ' ', a.point ? `${a.point.latitude}, ${a.point.longitude}` : ' ');
      return node;
    }), 'Belum ada alamat.');
    children.set(family.students.map((s) => {
      const node = children.template.cloneNode(true);
      node.querySelector('[id^="child-"]')?.remove();
      const [toggle, edit] = node.querySelectorAll('button');
      const contract = contracts.some((c) => c.family_id === family.id && c.status === 'active');
      toggle.setAttribute('data-wired', '');
      toggle.removeAttribute('onclick');
      fill(toggle, `${s.full_name}${s.grade ? ` · ${s.grade}` : ''}`, contract ? 'Kontrak Aktif' : s.school || ' ');
      bind(edit, () => form({
        title: `Ubah data ${s.full_name}`,
        fields: studentFields(s),
        onSubmit: async (v) => {
          await api(`/api/v1/students/${s.id}`, { method: 'PATCH', body: filled(v) });
          done('Data siswa diperbarui.');
        },
      }));
      return node;
    }), 'Belum ada siswa.');
    setText(byText(detail, 'span', 'Portal Orang Tua') || byText(detail, 'span', 'Belum punya portal'), family.parent_user_id ? 'Portal Orang Tua Aktif' : 'Belum punya portal');
  }

  function render() {
    const q = search.value.trim().toLowerCase();
    const shown = families.filter((f) => !q || `${f.name} ${f.primary_phone}`.toLowerCase().includes(q));
    const cards = shown.map((f) => {
      const card = cardTemplate.cloneNode(true);
      card.setAttribute('data-wired', '');
      const mine = contracts.filter((c) => c.family_id === f.id);
      fill(card, f.name, f.primary_phone, f.consent_at ? 'UU PDP Aktif' : 'Perlu Verifikasi', f.lead_source || 'Manual', mine.some((c) => c.status === 'active') ? 'Kontrak Aktif' : `${mine.length} kontrak`);
      card.onclick = () => show(f).catch((err) => toast(err.message));
      return card;
    });
    list.replaceChildren(...cards);
    detail.style.display = cards.length ? '' : 'none';
    if (cards.length) cards[0].click();
    else list.textContent = 'Belum ada keluarga.';
  }
  search.oninput = render;
  render();
}
