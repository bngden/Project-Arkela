import { useEffect, useState } from 'react';
import { api } from './api.jsx';

const EMPTY = { loading: true, items: [], more: false, error: '' };

// Setiap sumber data dimuat terpisah: satu service mati tidak mengosongkan seluruh halaman.
// `version` dinaikkan untuk memuat ulang setelah data diubah (data lama tetap tampil selama memuat).
export function useList(path, version = 0) {
  const [state, setState] = useState({ ...EMPTY, path });
  useEffect(() => {
    let alive = true;
    const done = (next) => alive && setState({ ...EMPTY, loading: false, path, ...next });
    api(path)
      .then((res) => done({ items: Array.isArray(res) ? res : res.items || res.data || [], more: Boolean(res.next_cursor) }))
      .catch((err) => done({ error: err.message }));
    return () => {
      alive = false;
    };
  }, [path, version]);
  // Hasil milik path lama (mis. filter cabang sebelumnya) tidak boleh ditampilkan.
  return state.path === path ? state : EMPTY;
}
