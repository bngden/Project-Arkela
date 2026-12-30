import { bind, byText, fill, listOf, NEXT, setText, waktu } from './dom.jsx';

const STATUS = { open: 'Open', in_progress: 'In Progress', waiting: 'Menunggu', resolved: 'Selesai', closed: 'Ditutup' };
const CATEGORY = { schedule: 'Jadwal', tutor: 'Tentor', billing: 'Tagihan', academic: 'Akademik', technical: 'Teknis', other: 'Lainnya' };
const ROLE = { parent: 'Orang Tua', tutor: 'Tentor', staff: 'Staf' };
const DONE = ['resolved', 'closed'];
const sent = new Map(); // balasan yang dikirim selama sesi ini, per tiket

export default async function wireKomunikasiAdmin(doc, { api, form, toast, reload, navigate }) {
  const tickets = listOf(await api('/api/v1/tickets?limit=100'));
  setText(doc.querySelector('#tab-btn-helpdesk span:not(.material-symbols-outlined)'), `Helpdesk & Tiket (${tickets.length})`);

  const list = doc.querySelector('#ticket-list');
  const template = list.querySelector('button').cloneNode(true);
  template.removeAttribute('onclick');
  const title = doc.querySelector('#thread-title');
  let thread = title.parentElement;
  while (!thread.querySelector('#ticket-reply')) thread = thread.parentElement;
  const reply = doc.querySelector('#ticket-reply');
  const statusSelect = doc.querySelector('#ticket-status-select');
  [reply, statusSelect].forEach((el) => el.setAttribute('data-wired', ''));
  const bubbles = [...thread.querySelectorAll('p')].find((p) => p.textContent.includes('Selamat pagi Admin'))?.parentElement.parentElement;
  const aside = statusSelect.closest('aside');
  // Kontrak terkait, penanggung jawab, dan SLA belum dikirim server.
  const context = byText(aside, 'p', 'Kontrak Terkait')?.parentElement?.parentElement;
  if (context && context !== aside && !context.contains(statusSelect)) context.style.display = 'none';
  const wa = doc.querySelector('#send-wa-check');
  if (wa) wa.closest('label, div').style.display = 'none';
  const followUp = byText(aside, 'span', 'Tindak Lanjuti')?.closest('button, a');
  if (followUp) bind(followUp, () => navigate('/admin/jadwal'));
  let selected;

  const renderThread = () => {
    const own = sent.get(selected.id) || [];
    const note = doc.createElement('p');
    note.textContent = 'Riwayat pesan belum bisa ditampilkan: server belum menyediakannya.';
    bubbles.replaceChildren(note, ...own.map((m) => {
      const p = doc.createElement('p');
      p.textContent = `Anda · ${waktu(m.at)} — ${m.body}`;
      return p;
    }));
  };
  function show(t) {
    selected = t;
    setText(doc.querySelector('#thread-id'), t.id.slice(-6).toUpperCase());
    setText(doc.querySelector('#thread-status-badge'), STATUS[t.status]);
    setText(title, t.subject);
    statusSelect.replaceChildren(...[t.status, ...NEXT.ticket[t.status]].map((value) => [value, STATUS[value]]).map(([value, label]) => Object.assign(doc.createElement('option'), { value, textContent: label })));
    statusSelect.value = t.status;
    reply.disabled = DONE.includes(t.status);
    renderThread();
  }
  statusSelect.onchange = async () => {
    try {
      await api(`/api/v1/tickets/${selected.id}`, { method: 'PATCH', body: { status: statusSelect.value } });
      toast('Status tiket diperbarui.');
      reload();
    } catch (err) {
      statusSelect.value = selected.status;
      toast(err.message);
    }
  };
  bind(byText(thread, 'button', 'Kirim Balasan'), async () => {
    const body = reply.value.trim();
    if (!selected || !body) return toast('Tulis balasan terlebih dahulu.');
    try {
      await api(`/api/v1/tickets/${selected.id}/messages`, { method: 'POST', body: { body } });
      sent.set(selected.id, [...(sent.get(selected.id) || []), { body, at: new Date().toISOString() }]);
      reply.value = '';
      renderThread();
      toast('Balasan terkirim.');
    } catch (err) {
      toast(err.message);
    }
    return undefined;
  });

  const filters = [...doc.querySelector('[aria-label="Filter tiket"]').querySelectorAll('button')];
  const activeClass = filters[0].className;
  const idleClass = filters[2].className;
  const groups = [(t) => !DONE.includes(t.status), null, (t) => DONE.includes(t.status)];
  filters[1].hidden = true; // SLA belum dikirim server
  let group = 0;
  function render() {
    filters.forEach((b, i) => { if (groups[i]) b.className = i === group ? activeClass : idleClass; });
    fill(filters[0], `Aktif (${tickets.filter(groups[0]).length})`);
    const shown = tickets.filter(groups[group]);
    list.replaceChildren(...shown.map((t) => {
      const card = template.cloneNode(true);
      card.setAttribute('data-wired', '');
      fill(card, t.id.slice(-6).toUpperCase(), STATUS[t.status], t.subject, ROLE[t.reporter_role] || t.reporter_role || 'Pelapor', CATEGORY[t.category] || t.category);
      card.onclick = () => show(t);
      return card;
    }));
    thread.style.display = shown.length ? '' : 'none';
    aside.style.display = shown.length ? '' : 'none';
    if (shown.length) show(shown[0]);
    else list.textContent = 'Tidak ada tiket.';
  }
  [0, 2].forEach((i) => bind(filters[i], () => { group = i; render(); }));
  render();

  bind(byText(doc, 'button', 'Buat Tiket Baru'), () => form({
    title: 'Buat Tiket Baru',
    fields: [
      { name: 'category', label: 'Kategori', type: 'select', options: Object.entries(CATEGORY) },
      { name: 'subject', label: 'Judul', required: true },
    ],
    onSubmit: async (v) => {
      await api('/api/v1/tickets', { method: 'POST', body: v });
      toast('Tiket dibuat.');
      reload();
    },
  }));

  // Server belum menyediakan kontrak terkait, penanggung jawab, dan SLA tiket.
  ['Kontrak Terkait', 'Penanggung Jawab'].forEach((name) => {
    const block = byText(aside, 'p', name)?.parentElement;
    if (block) block.style.display = 'none';
  });
  doc.querySelectorAll('#panel-broadcast p').forEach((el) => {
    if (el.textContent.includes('Tingkat terbaca')) el.textContent = 'Kuota dan tingkat terbaca belum tersedia dari server.';
  });

  // Angka contoh pada tab lain dikosongkan; aksinya belum disambungkan.
  doc.querySelectorAll('#panel-broadcast span, section[aria-label="Pratinjau Tab Lainnya"] p').forEach((el) => {
    if (!el.children.length && /\d{1,3}\.\d{3} \/|Kuota WA/.test(el.textContent)) el.textContent = 'Kuota WA belum tersedia dari server';
  });
  ['Buat Siaran Baru', 'Ekspor XLSX', 'Ekspor PDF'].forEach((name) => {
    const button = byText(doc, 'button', name);
    if (button) bind(button, () => toast('Belum disambungkan ke server.'));
  });
}
