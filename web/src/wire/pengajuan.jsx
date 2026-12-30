import { bind, listOf } from './dom.jsx';
import { rentang } from './data.jsx';

export const JENIS = { reschedule: 'Pindah jadwal', leave: 'Izin tidak hadir', substitute: 'Minta pengganti' };
export const STATUS = { pending: 'Menunggu', approved: 'Disetujui', rejected: 'Ditolak' };
const PEMOHON = { tutor: 'Tentor', parent: 'Orang tua' };

export const daftarPengajuan = (api, status) => api(`/api/v1/reschedule-requests${status ? `?status=${status}` : ''}`).then(listOf);
export const uraian = (r) => `${JENIS[r.type]} · ${rentang(r)}${r.proposed_starts_at ? ` → ${new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(r.proposed_starts_at))}` : ''}`;
export const pemohon = (r, dir) => (r.requester_role === 'tutor' ? `Tentor: ${dir.tutor(r.tutor_id)}` : PEMOHON[r.requester_role]);

// Tombol Setujui dan Tolak untuk satu pengajuan.
export function tombolKeputusan(doc, r, { api, form, toast, reload, dir }) {
  const putuskan = async (body) => {
    await api(`/api/v1/reschedule-requests/${r.id}/decide`, { method: 'POST', body });
    toast(body.decision === 'approved' ? 'Pengajuan disetujui.' : 'Pengajuan ditolak.');
    reload();
  };
  const wrap = Object.assign(doc.createElement('div'), { className: 'flex gap-2' });
  const button = (label, className, handler) => {
    const el = Object.assign(doc.createElement('button'), { type: 'button', textContent: label, className });
    bind(el, handler);
    wrap.append(el);
  };
  button('Setujui', 'px-3 py-1.5 rounded-md bg-indigo-arkela text-on-indigo-arkela text-[12px]', () => {
    if (r.type !== 'substitute') return putuskan({ decision: 'approved' }).catch((err) => toast(err.message));
    return form({
      title: 'Setujui dengan tentor pengganti',
      submit: 'Setujui',
      fields: [{ name: 'substitute_tutor_id', label: 'Tentor pengganti', type: 'select', options: dir.tutors.filter((t) => t.status === 'approved' && t.id !== r.tutor_id).map((t) => [t.id, t.full_name]) }],
      onSubmit: (v) => putuskan({ decision: 'approved', ...v }),
    });
  });
  button('Tolak', 'px-3 py-1.5 rounded-md border border-danger text-on-danger-bg text-[12px]', () => form({
    title: 'Tolak pengajuan',
    submit: 'Tolak',
    fields: [{ name: 'reason', label: 'Alasan penolakan', type: 'textarea', required: true }],
    onSubmit: (v) => putuskan({ decision: 'rejected', reason: v.reason }),
  }));
  return wrap;
}

export function kartuPengajuan(doc, r, context) {
  const card = Object.assign(doc.createElement('article'), { className: 'p-3 border-b krem-border flex flex-col gap-1 text-[12px]' });
  card.append(
    Object.assign(doc.createElement('strong'), { textContent: pemohon(r, context.dir) }),
    Object.assign(doc.createElement('span'), { textContent: uraian(r) }),
    Object.assign(doc.createElement('span'), { textContent: r.reason, className: 'text-text-secondary' }),
    tombolKeputusan(doc, r, context),
  );
  return card;
}
