// Pembantu untuk mengisi halaman desain dengan data server. Data hanya masuk lewat textContent.
export const byText = (doc, selector, text) => [...doc.querySelectorAll(selector)].find((el) => el.textContent.replace(/\s+/g, ' ').includes(text));

// Ambil alih klik sebuah elemen desain (mengganti onclick bawaannya).
export function bind(el, handler) {
  if (!el) return;
  el.setAttribute('data-wired', '');
  el.removeAttribute('onclick');
  el.onclick = (event) => {
    event.preventDefault();
    handler(event);
  };
}

export function setText(el, text) {
  if (el) el.textContent = text ?? '—';
}

export function setOptions(select, options) {
  select.setAttribute('data-wired', '');
  select.replaceChildren(...options.map(([value, label]) => {
    const option = select.ownerDocument.createElement('option');
    option.value = value;
    option.textContent = label;
    return option;
  }));
}

const BADGE = 'inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-md font-semibold shrink-0';
export const TONE = { info: 'bg-info-bg text-on-info-bg', warning: 'bg-warning-bg text-on-warning-bg', success: 'bg-success-bg text-on-success-bg', danger: 'bg-danger-bg text-on-danger-bg' };
export function badge(el, text, tone) {
  if (!el) return;
  el.className = `${BADGE} ${TONE[tone] || TONE.info}`;
  el.textContent = text;
}

export const rupiah = (n) => (n === null || n === undefined ? '—' : `Rp ${Number(n).toLocaleString('id-ID')}`);
export const tanggal = (value) => (value ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value)) : '—');
export const waktu = (value) => (value ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(value)) : '—');
export const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
export const listOf = (res) => (Array.isArray(res) ? res : res?.items || res?.data || []);

// Isi sel/blok desain tanpa bergantung pada susunan tag: teks ke elemen daun secara berurutan, sisanya dikosongkan.
export function fill(el, ...texts) {
  if (!el) return;
  const leaves = [...el.querySelectorAll('*')].filter((n) => !n.children.length && !n.classList.contains('material-symbols-outlined') && n.textContent.trim());
  if (!leaves.length) {
    el.textContent = texts.filter(Boolean).join(' · ') || '—';
    return;
  }
  leaves.forEach((leaf, i) => { leaf.textContent = i < texts.length ? texts[i] || '—' : ''; });
}

// Elemen pertama yang cocok dari beberapa kemungkinan selector (desain Owner dan Admin berbeda id).
export const pick = (doc, ...selectors) => selectors.map((s) => doc.querySelector(s)).find(Boolean) || null;

// Temukan baris berulang pada desain dari teks dua contoh pertamanya -> { template, set(baris, pesanKosong) }.
export function repeated(root, first, second) {
  let node = [...root.querySelectorAll('*')].find((n) => !n.children.length && n.textContent.includes(first));
  while (node?.parentElement && !node.parentElement.textContent.includes(second)) node = node.parentElement;
  if (!node) return null;
  // Hanya contoh baris yang dibuang; judul dan tombol pada wadah yang sama tetap ada.
  const samples = [...node.parentElement.children].filter((c) => c === node || c.className === node.className || c.textContent.includes(second));
  const marker = root.ownerDocument.createElement('div');
  node.before(marker);
  return {
    template: node.cloneNode(true),
    set(rows, empty) {
      samples.forEach((s) => s.remove());
      marker.replaceChildren(...rows);
      marker.className = node.parentElement?.className || '';
      marker.style.display = 'contents';
      if (!rows.length) {
        marker.style.display = '';
        marker.textContent = empty;
      }
    },
  };
}

// Salinan mesin status di packages/contracts (statuses.js) agar hanya pilihan yang sah yang ditawarkan.
export const NEXT = {
  lead: { new: ['contacted', 'lost'], contacted: ['trial', 'negotiation', 'converted', 'lost'], trial: ['negotiation', 'converted', 'lost'], negotiation: ['converted', 'lost'], converted: [], lost: [] },
  tenant: { trial: ['active', 'terminated'], active: ['past_due'], past_due: ['active', 'suspended'], suspended: ['active', 'terminated'], terminated: [] },
  ticket: { open: ['in_progress', 'resolved'], in_progress: ['waiting', 'resolved'], waiting: ['in_progress', 'resolved'], resolved: ['closed', 'in_progress'], closed: [] },
};
