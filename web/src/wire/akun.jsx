import { bind, byText, fill, listOf, setText, waktu } from './dom.jsx';
import { logout, TENANT_SLUG } from '../lib/api.jsx';
import { application, published } from './public-site.mjs';

const ROLE = { owner: 'Owner', admin: 'Admin / Manajer' };
const initials = (name) => name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('');

export default async function wireAkun(doc, { api, navigate, form, reload, toast }) {
  const me = await api('/api/v1/me');
  const [branches, site] = await Promise.all([
    api('/api/v1/branches?limit=100').then(listOf),
    api('/public/v1/site').catch(() => null),
  ]);
  const profile = doc.querySelector('section[aria-label="Ringkasan Profil Pengguna"]');
  if (me.roles.includes('owner') && site && !site.maintenance) {
    const editor = doc.createElement('section');
    editor.className = 'p-4 flex flex-col gap-3';
    profile.after(editor);
    const button = (label, action) => {
      const el = Object.assign(doc.createElement('button'), {
        type: 'button', textContent: label, className: 'p-3 border rounded-md text-indigo-arkela',
      });
      bind(el, action);
      editor.append(el);
    };
    async function save(body) {
      await api('/api/v1/site/settings', { method: 'PUT', body });
      toast('Situs diperbarui.');
      reload();
    }
    button('Kontak publik dan penerimaan lamaran', () => form({
      title: 'Kontak publik',
      fields: [
        { name: 'email', label: 'Email lamaran', value: site.contact_email || '' },
        { name: 'phone', label: 'WhatsApp (62...)', value: site.contact_phone || '' },
      ],
      onSubmit: (v) => save({ contact_email: v.email.trim() || null, contact_phone: v.phone.trim() || null }),
    }));
    for (const type of ['lowongan', 'cabang', 'testimoni']) {
      const sections = site.sections || [];
      const edit = (section, item) => form({
        title: (item ? 'Kelola ' : 'Terbitkan ') + type,
        note: 'Semua informasi ini akan terlihat oleh publik. Pastikan Anda memiliki izin publikasi.',
        fields: [
          { name: 'title', label: 'Judul atau nama', required: true, value: item?.title || '' },
          { name: 'body', label: 'Keterangan', type: 'textarea', required: true, value: item?.body || '' },
          ...(item ? [{ name: 'action', label: 'Tindakan', type: 'select', options: [['save', 'Perbarui'], ['remove', 'Hapus dari situs']] }] : []),
        ],
        onSubmit: async (v) => {
          const next = { ...item, title: v.title.trim(), body: v.body.trim(), published: true };
          if (!next.title || !next.body) throw new Error('Lengkapi judul dan keterangan.');
          if (type === 'lowongan' && v.action !== 'remove' && !application(site, next.title)) {
            throw new Error('Isi kontak publik untuk menerima lamaran dahulu.');
          }
          const current = await api('/public/v1/site');
          if (JSON.stringify(current.sections) !== JSON.stringify(sections)) throw new Error('Konten berubah. Muat ulang halaman.');
          const items = section?.items || [];
          const updated = item ? items.flatMap((i) => i !== item ? [i] : v.action === 'remove' ? [] : [next]) : [...items, next];
          await save({ sections: section ? sections.map((s) => s === section ? { ...s, items: updated } : s)
            : [...sections, { type, items: updated }] });
        },
      });
      const groups = sections.filter((s) => s.type === type);
      button('Tambah ' + type, () => edit(groups[0]));
      for (const group of groups) {
        for (const item of published({ sections: [group] }, type)) {
          button('Kelola ' + type + ' · ' + item.title, () => edit(group, item));
        }
      }
    }
  }
  const name = profile.querySelector('h2');
  setText(name.closest('section').querySelector('.rounded-full'), initials(me.full_name));
  setText(name, me.full_name);
  setText(name.nextElementSibling, me.roles.map((r) => ROLE[r] || r).join(', '));
  setText(profile.querySelector('p'), me.email || me.phone || '—');
  const tenant = byText(profile, 'span', 'slug:');
  if (tenant) tenant.textContent = `${site?.tenant?.name || site?.name || 'Lembaga'} (slug: ${TENANT_SLUG})`;
  bind(byText(profile, 'button', 'Logout'), async () => { await logout(); navigate('/masuk', { replace: true }); });

  const scope = doc.querySelector('section[aria-label="Peran, Izin dan Cakupan Cabang"]');
  const endpoint = byText(scope, 'span', 'GET /');
  if (endpoint) endpoint.style.display = 'none';
  const list = scope.querySelector('ul');
  const sample = list.querySelector('li').cloneNode(true);
  const mine = me.roles.includes('owner') ? branches : branches.filter((b) => me.branch_ids?.includes(b.id));
  list.replaceChildren(...mine.map((b) => {
    const item = sample.cloneNode(true);
    fill(item, b.name, b.code || '');
    return item;
  }));
  // Izin tambahan per akun; izin bawaan peran tidak ikut dikirim server.
  const chip = byText(scope, 'span', 'leads:manage');
  if (chip) {
    const host = chip.parentElement;
    const template = chip.cloneNode(true);
    host.replaceChildren(...(me.perms?.length ? me.perms : ['Sesuai peran']).map((perm) => {
      const item = template.cloneNode(true);
      item.textContent = perm;
      return item;
    }));
  }
  setText(byText(scope, 'span, p', 'Terakhir login'), `Terakhir login: ${waktu(me.last_login_at)}`);
  setText(byText(scope, 'span, p', 'ID:'), `ID: ${me.id.slice(-12)}`);
}
