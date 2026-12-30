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

// Mode contoh: tampilkan data dari desain, bukan dari server.
export const demoForced = () => localStorage.getItem('arkela.demo') === '1';
export const setDemo = (on) => {
  localStorage.setItem('arkela.demo', on ? '1' : '0');
  window.location.reload();
};
export const hasRole = (...roles) => Boolean(getSession()?.user?.roles?.some((r) => roles.includes(r)));
export const isLive = (...roles) => !demoForced() && hasRole(...roles);

export function DemoBar({ live }) {
  if (live) {
    return <button className="demo-bar ghost" onClick={() => setDemo(true)}>Lihat dengan data contoh desain</button>;
  }
  return (
    <div className="demo-bar">
      Data contoh dari desain, bukan data server.
      {demoForced() && <button onClick={() => setDemo(false)}>Kembali ke data asli</button>}
    </div>
  );
}
