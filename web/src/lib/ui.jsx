import { useEffect, useState } from 'react';
import { getSession } from './api.jsx';

// Pemberitahuan singkat untuk tombol yang belum tersambung ke server.
export const toast = (text = 'Aksi ini belum tersambung ke server.') => window.dispatchEvent(new CustomEvent('arkela:toast', { detail: text }));

export function Toast() {
  const [text, setText] = useState('');
  useEffect(() => {
    let timer;
    const show = (e) => {
      setText(e.detail);
      clearTimeout(timer);
      timer = setTimeout(() => setText(''), 2500);
    };
    window.addEventListener('arkela:toast', show);
    return () => window.removeEventListener('arkela:toast', show);
  }, []);
  return <div className="toast" role="status" hidden={!text}>{text}</div>;
}

export const hasRole = (...roles) => Boolean(getSession()?.user?.roles?.some((r) => roles.includes(r)));
