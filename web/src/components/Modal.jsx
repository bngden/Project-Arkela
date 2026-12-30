import { useEffect, useRef } from 'react';

// <dialog> bawaan browser: fokus terkunci di dalamnya dan Escape menutup.
export default function Modal({ title, subtitle, side, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);
  return (
    <dialog ref={ref} className={side ? 'modal side' : 'modal'} onClose={onClose}>
      <div className="modal-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p className="sub">{subtitle}</p>}
        </div>
        <button type="button" className="btn" onClick={() => ref.current.close()}>Tutup</button>
      </div>
      {children}
    </dialog>
  );
}
