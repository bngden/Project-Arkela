import { useEffect, useState } from 'react';
import Modal from './Modal.jsx';
import { api } from '../lib/api.jsx';
import { toast } from '../lib/ui.jsx';
import { listOf, waktu } from '../wire/dom.jsx';

export const unreadNotifications = async () => listOf(await api('/api/v1/notifications?limit=100')).filter((n) => !n.read_at).length;

// Angka pada lonceng desain; titik atau angka contoh disembunyikan bila tidak ada yang belum dibaca.
export function paintBell(bell, count) {
  const badge = bell?.querySelector('span:not(.material-symbols-outlined)');
  if (!badge) return;
  bell.setAttribute('aria-label', count ? `Notifikasi (${count} belum dibaca)` : 'Notifikasi');
  badge.textContent = count > 99 ? '99+' : String(count);
  Object.assign(badge.style, {
    display: count ? 'flex' : 'none', alignItems: 'center', justifyContent: 'center', top: '2px', right: '2px',
    width: 'auto', minWidth: '16px', height: '16px', padding: '0 4px', borderRadius: '99px', fontSize: '10px', fontWeight: '600', lineHeight: '16px',
  });
}

// Server menyusun isi dari data mentah: rapikan waktu ISO, buang ID dan tautan bayar mentah.
const readable = (body) => String(body || '').split(' · ')
  .filter((part) => !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$|^\/pay\//.test(part))
  .map((part) => (/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(part) ? waktu(part) : part))
  .join(' · ');

// Panel samping berisi notifikasi akun yang sedang masuk.
export default function Notifications({ onCount, onClose }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/v1/notifications?limit=100').then((res) => setItems(listOf(res))).catch((err) => setError(err.message));
  }, []);

  const unread = (items || []).filter((n) => !n.read_at);

  async function read(targets) {
    const results = await Promise.allSettled(targets.map((n) => api(`/api/v1/notifications/${n.id}/read`, { method: 'POST', body: {} })));
    const done = new Set(targets.filter((_, i) => results[i].status === 'fulfilled').map((n) => n.id));
    const next = items.map((n) => (done.has(n.id) ? { ...n, read_at: new Date().toISOString() } : n));
    setItems(next);
    onCount(next.filter((n) => !n.read_at).length);
    const failed = results.find((r) => r.status === 'rejected');
    if (failed) toast(failed.reason.message);
  }

  return (
    <Modal side title="Notifikasi" subtitle={items ? `${unread.length} belum dibaca` : ''} onClose={onClose}>
      {error && <p className="empty error">{error}</p>}
      {!items && !error && <p className="empty">Memuat…</p>}
      {items?.length === 0 && <p className="empty">Belum ada notifikasi.</p>}
      {unread.length > 1 && <button type="button" className="btn small" onClick={() => read(unread)}>Tandai semua dibaca</button>}
      <ul className="notifications">
        {(items || []).map((n) => (
          <li key={n.id} className={n.read_at ? '' : 'unread'}>
            <b>{n.title}</b>
            <p>{readable(n.body)}</p>
            <div>
              <time>{waktu(n.created_at)}</time>
              {!n.read_at && <button type="button" className="link" onClick={() => read([n])}>Tandai dibaca</button>}
            </div>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
