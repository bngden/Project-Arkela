/* global window, document, MutationObserver */
'use strict';
// Penghubung halaman desain (di dalam iframe) dengan aplikasi React di luarnya.
(() => {

  const send = (message) => window.parent.postMessage({ arkela: true, ...message }, window.location.origin);
  const labelOf = (el) => {
    const copy = el.cloneNode(true);
    copy.querySelectorAll('.material-symbols-outlined, svg').forEach((n) => n.remove());
    return (copy.textContent || '').replace(/\s+/g, ' ').trim();
  };

  let changed = false;
  new MutationObserver(() => { changed = true; }).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });

  document.addEventListener('click', (event) => {
    const el = event.target.closest('a, button, [role="button"]');
    if (!el) {
      // Kartu akun di kaki sidebar berupa <div>, bukan tautan.
      const card = event.target.closest('aside .rounded-md, aside .rounded-lg');
      if (card?.textContent.includes('Akun Saya')) send({ label: 'Akun Saya', aria: '', icon: '', handled: true });
      return;
    }
    if (el.tagName === 'A') event.preventDefault();
    // Elemen yang sudah tersambung ke server ditangani aplikasi.
    if (el.closest('[data-wired]')) return;
    const icon = el.querySelector('.material-symbols-outlined')?.textContent.trim() || '';
    changed = false;
    // Tautan lompat (#bagian) diblokir preventDefault di atas, jadi digulirkan di sini.
    const href = el.getAttribute('href') || '';
    const section = href.length > 1 && href.startsWith('#') ? document.getElementById(href.slice(1)) : null;
    if (section) section.scrollIntoView({ behavior: 'smooth' });
    // Parent memutuskan apakah label ini punya tujuan; bila tidak dan desain tidak bereaksi, muncul pemberitahuan.
    setTimeout(() => send({ label: labelOf(el), aria: el.getAttribute('aria-label') || '', icon, href, handled: changed || Boolean(section) }), 60);
  }, true);

  document.addEventListener('submit', (event) => {
    event.preventDefault();
    if (event.target.closest('[data-wired]')) return;
    send({ label: '', aria: '', icon: '', handled: false });
  });
})();
