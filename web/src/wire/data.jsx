import { listOf, tanggal } from './dom.jsx';

// Nama kontrak, tentor, dan siswa untuk layar yang hanya menerima ID dari server.
export async function directory(api) {
  const [contracts, tutors] = await Promise.all(['/api/v1/contracts?limit=100', '/api/v1/tutors?limit=100'].map((p) => api(p).then(listOf)));
  const families = new Map();
  const ids = [...new Set(contracts.map((c) => c.family_id))];
  await Promise.all(ids.map((id) => api(`/api/v1/families/${id}`).then((f) => families.set(id, f)).catch(() => {})));
  const students = new Map([...families.values()].flatMap((f) => (f.students || []).map((s) => [s.id, s.full_name])));
  return {
    contracts,
    tutors,
    contract: (id) => contracts.find((c) => c.id === id),
    family: (id) => families.get(id),
    tutor: (id) => tutors.find((t) => t.id === id)?.full_name || 'Belum ditetapkan',
    students: (list = []) => list.map((id) => students.get(id)).filter(Boolean).join(', ') || 'Siswa',
  };
}

export const jam = (v) => new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(new Date(v));
export const rentang = (s) => `${tanggal(s.starts_at)} · ${jam(s.starts_at)}–${jam(s.ends_at)}`;

export const SESI = {
  scheduled: ['Terjadwal', 'info'], on_hold: ['Ditahan', 'warning'], ongoing: ['Berlangsung', 'warning'], done: ['Selesai', 'success'],
  reported: ['Dilaporkan', 'success'], disputed: ['Disengketakan', 'danger'], rescheduled: ['Dipindah', 'warning'], cancelled: ['Dibatalkan', 'danger'], no_show: ['Tidak hadir', 'danger'],
};
export const MODE = { home_visit: 'Home Visit', branch: 'Tatap Muka', online: 'Online' };

export function emptyRow(tbody, columns, text) {
  const tr = tbody.ownerDocument.createElement('tr');
  const td = tbody.ownerDocument.createElement('td');
  td.colSpan = columns;
  td.className = 'py-6 px-3 text-center text-text-secondary';
  td.textContent = text;
  tr.append(td);
  tbody.replaceChildren(tr);
}
