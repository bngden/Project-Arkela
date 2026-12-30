import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { DESIGN, targetOf } from '../screens/design.jsx';
import { getSession, logout } from '../lib/api.jsx';
import { toast } from '../lib/ui.jsx';

// Menampilkan halaman desain Stitch apa adanya, lengkap dengan CSS dan interaksinya.
export default function Design({ route, onLive }) {
  const navigate = useNavigate();
  const frame = useRef(null);

  useEffect(() => {
    async function onMessage(event) {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow || !event.data?.arkela) return;
      const { label, icon, handled } = event.data;
      if (icon === 'logout' || /^(logout|keluar( dari akun)?)$/i.test(label)) {
        if (getSession()) await logout();
        navigate('/layar');
        return;
      }
      const target = targetOf(route, event.data);
      if (target !== null && target !== route) navigate(target);
      else if (target === null && !handled) toast();
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [route, navigate]);

  return (
    <>
      <iframe ref={frame} key={route} className="design" title="Layar Arkela" src={`/desain/${DESIGN[route]}.html`} />
      {onLive && <button className="live-switch" onClick={onLive}>Lihat data asli</button>}
    </>
  );
}
