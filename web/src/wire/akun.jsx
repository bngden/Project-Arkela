import { bind, byText, fill, listOf, setText, waktu } from './dom.jsx';
import { logout, TENANT_SLUG } from '../lib/api.jsx';

const ROLE = { owner: 'Owner', admin: 'Admin / Manajer' };
const initials = (name) => name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('');

export default async function wireAkun(doc, { api, navigate }) {
  const me = await api('/api/v1/me');
  const [branches, site] = await Promise.all([
    api('/api/v1/branches?limit=100').then(listOf),
    api('/public/v1/site').catch(() => null),
  ]);
  const profile = doc.querySelector('section[aria-label="Ringkasan Profil Pengguna"]');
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
