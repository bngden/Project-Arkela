import { bind, byText, fill, listOf, repeated, setText } from './dom.jsx';
import { emptyRow } from './data.jsx';

export default async function wireCabangAdmin(doc, { api, toast }) {
  const branches = listOf(await api('/api/v1/branches?limit=100')).sort((a, b) => Number(b.is_active) - Number(a.is_active));
  const list = doc.querySelector('section[aria-label="Daftar Cabang yang Ditugaskan"]');
  const cards = repeated(list, 'Cabang Jakarta Selatan', 'Cabang Depok');
  const title = doc.querySelector('#rooms-panel-title');
  const tbody = doc.querySelector('#rooms-table-body');
  // Server belum menyediakan daftar ruangan; hanya penambahan yang bisa dilakukan.
  const added = [];
  const sample = tbody.querySelector('tr').cloneNode(true);
  const nameInput = doc.querySelector('#room-name');
  const capInput = doc.querySelector('#room-cap');
  [nameInput, capInput].forEach((el) => el.setAttribute('data-wired', ''));
  const facilities = byText(doc, 'span', 'Fasilitas:')?.parentElement;
  if (facilities) facilities.style.display = 'none';
  let selected = null;

  function renderRooms() {
    const mine = added.filter((r) => r.branch === selected.id);
    if (!mine.length) return emptyRow(tbody, 4, 'Daftar ruangan belum bisa ditampilkan: server belum menyediakannya. Ruangan yang ditambahkan sekarang akan muncul di sini.');
    return tbody.replaceChildren(...mine.map((r) => {
      const tr = sample.cloneNode(true);
      const cells = tr.querySelectorAll('td');
      fill(cells[0], r.name);
      fill(cells[1], `${r.capacity} siswa`);
      fill(cells[2], '—');
      fill(cells[3], 'Aktif');
      return tr;
    }));
  }

  function choose(branch, card) {
    selected = branch;
    [...card.parentElement.children].forEach((c) => { c.style.outline = ''; });
    card.style.outline = '2px solid #2b3a8c';
    setText(title, `Daftar Ruangan · ${branch.name}`);
    renderRooms();
  }

  const nodes = branches.map((b) => {
    const card = cards.template.cloneNode(true);
    card.setAttribute('data-wired', '');
    card.removeAttribute('onclick');
    fill(card, b.code, b.name, b.address || 'Alamat belum diisi', b.is_active ? 'Aktif' : 'Nonaktif', 'Koordinat & Geofence',
      b.latitude === null ? 'Belum diatur' : `${b.latitude}, ${b.longitude}`, 'Kelola ruangan');
    card.onclick = () => choose(b, card);
    return card;
  });
  cards.set(nodes, 'Belum ada cabang.');
  if (branches.length) choose(branches[0], nodes[0]);

  bind(byText(doc, 'button', 'Tambah Ruangan'), () => nameInput.focus());
  bind(byText(doc, 'button', 'Simpan Ruangan'), async () => {
    const name = nameInput.value.trim();
    if (!selected || !name) return toast('Isi nama ruangan.');
    try {
      const capacity = Number(capInput.value) || 1;
      await api(`/api/v1/branches/${selected.id}/rooms`, { method: 'POST', body: { name, capacity } });
      added.push({ branch: selected.id, name, capacity });
      nameInput.value = '';
      toast('Ruangan ditambahkan.');
      renderRooms();
    } catch (err) {
      toast(err.message);
    }
    return undefined;
  });
}
