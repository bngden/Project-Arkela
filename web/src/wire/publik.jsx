import { published, application, captcha } from './public-site.mjs';
import { bind, byText, fill, listOf, rupiah, setText } from './dom.jsx';
import { publicPost } from '../lib/api.jsx';

const MODE = { home_visit: 'Home Visit', branch: 'Di Cabang', online: 'Online' };
const hide = (el) => { if (el) el.style.display = 'none'; };
const note = (doc, text) => Object.assign(doc.createElement('p'), { textContent: text, className: 'p-4 text-text-secondary' });
const lock = (...els) => els.forEach((el) => el?.setAttribute('data-wired', ''));

export async function profil(doc, { api, toast }) {
  const [site, packages] = await Promise.all([api('/public/v1/site'), api('/public/v1/packages').then(listOf)]);
  const hero = doc.querySelector('#beranda');
  setText(hero.querySelector('h1'), site.tagline || site.name);
  const intro = hero.querySelector('h1').parentElement.querySelector('p');

  if (site.maintenance) throw new Error(site.message);
  setText(intro, site.about || '');
  doc.querySelectorAll('[data-name]').forEach((el) => setText(el, site.name));
  setText(doc.querySelector('[data-city]'), site.city || '');
  const contact = [site.contact_phone, site.contact_email].filter(Boolean).join(' / ');
  setText(doc.querySelector('[data-contact]'), contact);
  for (const [type, heading] of [['testimoni', 'Testimoni'], ['cabang', 'Cabang']]) {
    const section = doc.getElementById(type);
    const items = published(site, type);
    if (!items.length) continue;
    section.hidden = false;
    section.style.cssText = 'max-width:72rem;margin:auto;padding:2rem';
    section.append(Object.assign(doc.createElement('h2'), { textContent: heading, className: 'font-headline text-title-md' }));
    for (const item of items) section.append(note(doc, item.title + ' — ' + item.body));
  }

  const program = doc.querySelector('#program');
  let chosen = '';
  const card = program.querySelector('article').cloneNode(true);
  const grid = program.querySelector('article').parentElement;
  program.querySelectorAll('[role="group"]').forEach(hide);
  hide(program.querySelector('#toggle-show-price')?.closest('label'));
  [...program.querySelectorAll('button')].filter((b) => !b.closest('article')).forEach(hide);
  grid.replaceChildren(...packages.map((p) => {
    const item = card.cloneNode(true);
    const total = p.price_per_session * p.quota_sessions + (p.registration_fee || 0);
    fill(item, p.class_type === 'private' ? 'Privat' : 'Kelompok', MODE[p.mode] || p.mode, p.name,
      p.subjects?.length ? p.subjects.join(', ') : 'Paket belajar', 'Jumlah Pertemuan', `${p.quota_sessions} Sesi`,
      'Durasi per Sesi', `${p.session_duration_min} Menit`, 'Biaya Paket', rupiah(total), 'Pilih Program');
    bind(item.querySelector('button, a'), () => {
      chosen = p.name;
      selection.textContent = 'Program pilihan: ' + chosen;
      form.scrollIntoView({ behavior: 'smooth' });
    });
    return item;
  }));
  if (!packages.length) grid.append(note(doc, 'Belum ada paket yang dipublikasikan.'));

  const form = doc.querySelector('form');
  const selection = note(doc, '');
  form.prepend(selection);
  const challenge = captcha(doc, form, import.meta.env.VITE_TURNSTILE_SITE_KEY, contact ? ' Hubungi ' + contact + '.' : '');
  let sending = false;
  const [parent, student] = form.querySelectorAll('input[type="text"]');
  const address = [...form.querySelectorAll('input[type="text"]')].at(-1);
  const phone = form.querySelector('#reg-wa');
  const [level, mode, gender] = form.querySelectorAll('select');
  lock(form);
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (sending || !challenge?.ready()) return;
    const digits = phone.value.replace(/\D/g, '').replace(/^(62|0)/, '');
    if (!parent.value.trim() || digits.length < 8) return toast('Isi nama orang tua dan nomor WhatsApp.');
    const subjects = [...form.querySelectorAll('input[type="checkbox"]:checked')].map((c) => c.parentElement.textContent.trim()).join(', ');
    try {
      sending = true;
      await publicPost('/public/v1/leads', {
        parent_name: parent.value.trim(),
        phone: `62${digits}`,
        student_name: student.value.trim() || null,
        level_text: level.value,
        subjects_text: subjects || null,
        notes: `${chosen ? 'Program: ' + chosen + '. ' : ''}Mode: ${mode.value}. Tentor: ${gender.value}.${address.value.trim() ? ` Alamat: ${address.value.trim()}` : ''}`,
        captcha_token: challenge.take(),
      });
      toast('Pendaftaran terkirim. Admin akan menghubungi lewat WhatsApp.');
      form.reset();
      chosen = '';
      selection.textContent = '';
    } catch (err) {
      toast(err.message);
    } finally {
      sending = false;
      challenge.reset();
    }
    return undefined;
  };
}

export async function karir(doc, { api }) {
  const site = await api('/public/v1/site');
  if (site.maintenance) throw new Error(site.message);
  const list = doc.querySelector('#vacancy-list');
  setText(doc.querySelector('h1'), 'Lowongan tentor di ' + site.name);
  const jobs = published(site, 'lowongan');
  if (!jobs.length) list.append(note(doc, 'Saat ini belum ada lowongan terbuka.'));
  for (const job of jobs) {
    const article = doc.createElement('article');
    article.append(Object.assign(doc.createElement('h2'), { textContent: job.title }), note(doc, job.body));
    const channel = application(site, job.title);
    if (channel) {
      const [label, href] = channel;
      article.append(note(doc, 'Lengkapi dan kirim lamaran di aplikasi ' + label + '.'),
        Object.assign(doc.createElement('a'), { href, target: '_blank', rel: 'noopener noreferrer', textContent: 'Lamar via ' + label }));
    } else {
      article.append(note(doc, 'Kontak penerimaan lamaran belum tersedia.'));
    }
    list.append(article);
  }
}

// Wizard setup: desain hanya memuat langkah cabang dan ruangan.
export async function setup(doc, { api, navigate, toast, form }) {
  const branch = listOf(await api('/api/v1/branches?limit=100'))[0];
  const field = (id) => doc.querySelector(id);
  // Skrip desain memasang pendengar sendiri (menambah ruangan contoh); salinan tombol membuangnya.
  ['#btn-add-room', '#btn-next', '#btn-back'].forEach((id) => field(id).replaceWith(field(id).cloneNode(true)));
  const [name, code, address] = ['#branch-name', '#branch-code', '#branch-address'].map(field);
  name.value = branch?.name || '';
  code.value = branch?.code || '';
  address.value = branch?.address || '';
  if (branch) code.readOnly = true; // kode cabang tidak bisa diubah
  const coords = field('#gps-coords');
  setText(coords, branch?.latitude ? `${branch.latitude}, ${branch.longitude}` : 'Belum diatur');
  const rooms = field('#room-list-body');
  rooms.replaceChildren();
  bind(field('#btn-add-room'), () => form({
    title: 'Tambah ruangan',
    submit: 'Tambah',
    fields: [{ name: 'name', label: 'Nama ruangan', required: true }, { name: 'capacity', label: 'Kapasitas (siswa)', type: 'number', required: true, value: 4 }],
    onSubmit: async (v) => {
      const row = rooms.insertRow();
      [v.name, `${Number(v.capacity) || 1} siswa`].forEach((text) => { row.insertCell().textContent = text; });
      const remove = Object.assign(doc.createElement('button'), { type: 'button', textContent: 'Hapus' });
      bind(remove, () => row.remove());
      row.insertCell();
      row.insertCell().append(remove);
    },
  }));
  hide(byText(doc, 'span', 'Saran cepat')?.parentElement);
  setText(byText(doc, 'p', 'Halo Kak'), 'Lengkapi cabang utama dan ruangannya.');

  bind(field('#btn-back'), () => navigate('/'));
  bind(field('#btn-next'), async () => {
    if (!name.value.trim() || !code.value.trim()) return toast('Isi nama dan kode cabang.');
    const body = { name: name.value.trim(), address: address.value.trim() };
    try {
      const saved = branch
        ? await api(`/api/v1/branches/${branch.id}`, { method: 'PATCH', body })
        : await api('/api/v1/branches', { method: 'POST', body: { ...body, code: code.value.trim() } });
      for (const row of field('#room-list-body').rows) {
        const [room, capacity] = [...row.cells].map((c) => c.textContent.trim());
        await api(`/api/v1/branches/${saved.id}/rooms`, { method: 'POST', body: { name: room, capacity: Number(capacity.replace(/\D/g, '')) || 1 } });
        row.remove();
      }
      toast('Cabang tersimpan.');
      navigate('/');
    } catch (err) {
      toast(err.message);
    }
    return undefined;
  });
}
