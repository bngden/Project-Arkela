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

  const renderThread = async () => {
    const ticket = selected;
    let rows;
    try {
      rows = listOf(await api(`/api/v1/tickets/${ticket.id}/messages`)).map((m) => {
        const p = doc.createElement('p');
        p.textContent = `${m.mine ? 'Anda' : 'Lawan bicara'} · ${waktu(m.created_at)} — ${m.body}`;
        return p;
      });
    } catch (err) {
      rows = [Object.assign(doc.createElement('p'), { textContent: err.message })];
    }
    if (ticket !== selected) return;
    bubbles.replaceChildren(...(rows.length ? rows : [Object.assign(doc.createElement('p'), { textContent: 'Belum ada pesan.' })]));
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
  // Hanya templat WhatsApp tanpa isian yang bisa disiarkan dari layar ini.
  bind(byText(doc, 'button', 'Buat Siaran Baru'), async () => {
    const families = listOf(await api('/api/v1/families?limit=100'));
    const recipients = [...new Set(families.filter((f) => f.wa_opt_in && f.primary_phone).map((f) => f.primary_phone))];
    form({
      title: 'Buat Siaran Baru',
      note: `Akan dikirim lewat WhatsApp ke ${recipients.length} keluarga yang menyetujui pesan.`,
      submit: `Kirim ke ${recipients.length} nomor`,
      fields: [
        { name: 'template_code', label: 'Pesan', type: 'select', options: [['N-11', 'Jadwal sesi telah berubah.'], ['N-12', 'Sesi telah dibatalkan.']] },
      ],
      onSubmit: async (v) => {
        if (!recipients.length) return toast('Tidak ada penerima.');
        await api('/api/v1/broadcasts', { method: 'POST', idempotent: true, body: { template_code: v.template_code, category: 'utility', segment: { recipients } } });
        toast('Siaran masuk antrean kirim.');
        return undefined;
      },
    });
  });

  [['Ekspor XLSX', 'xlsx'], ['Ekspor PDF', 'pdf']].forEach(([name, format]) => bind(byText(doc, 'button', name), () => form({
    title: name,
    submit: 'Buat berkas',
    fields: [
      { name: 'report_type', label: 'Laporan', type: 'select', options: [['operational', 'Operasional'], ['revenue', 'Pendapatan'], ['payroll', 'Payroll'], ['quota', 'Kuota']] },
      { name: 'period', label: 'Periode (TTTT-BB)', required: true, value: new Date().toISOString().slice(0, 7) },
    ],
    onSubmit: async (v) => {
      let job = await api('/api/v1/reports/exports', { method: 'POST', body: { ...v, format } });
      for (let i = 0; i < 15 && !['done', 'failed'].includes(job.status); i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        job = await api(`/api/v1/reports/exports/${job.id}`);
      }
      if (job.status !== 'done' || !job.url) return toast(job.status === 'failed' ? 'Pembuatan berkas gagal.' : 'Berkas belum selesai; coba lagi sebentar.');
      doc.defaultView.parent.open(job.url, '_blank', 'noopener');
      toast('Berkas siap diunduh.');
      return undefined;
    },
  })));
}
