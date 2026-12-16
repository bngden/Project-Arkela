'use strict';

const { errors } = require('@arkela/common');
const escape = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const rupiah = (value) => 'Rp' + BigInt(value).toLocaleString('id-ID');
const date = (value) =>
  new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date(value));

function page({ title, ref, tag, info, headers, rows, summary, label, total, note }) {
  const cells = (values, element) => values.map((v) => '<' + element + '>' + escape(v) + '</' + element + '>').join('');
  return `<!doctype html><html lang="id"><meta charset="utf-8"><title>${escape(title)}</title>
<style>
@page{size:A4;margin:17mm 17mm 19mm}
*{box-sizing:border-box}body{margin:0;color:#153149;font:14px/1.55 "Liberation Sans",sans-serif}
header,section,aside,footer{display:flex;align-items:center;justify-content:space-between}
header{padding:0 0 17px;border-bottom:3px solid #067f72}
.brand{font-size:23px;letter-spacing:3px;font-weight:800}.brand b{display:inline-block;background:#067f72;color:white;border-radius:9px;padding:1px 8px;margin-right:9px;letter-spacing:0}
small,th{font-size:11px;font-weight:700;letter-spacing:1.3px;text-transform:uppercase;color:#546e80}
h1{font-size:35px;line-height:1.15;margin:0 0 6px;letter-spacing:-1px}
section{padding:32px 0 26px}strong{font-weight:600;color:#087465;background:#dbf4eb;border-radius:18px;padding:6px 14px;font-size:12px}
.info{display:grid;grid-template-columns:1fr 1fr;gap:18px;background:#f1f5f8;padding:20px;border-radius:10px;margin-bottom:28px}
.info div{overflow-wrap:anywhere}.info small{display:block;margin-bottom:3px}
table{border-collapse:collapse;width:100%}th,td{padding:12px 9px;text-align:right;border-bottom:1px solid #d6e1e6}
th{background:#19384f;color:white;font-size:10px}td:first-child,th:first-child{text-align:left}
td:first-child{overflow-wrap:anywhere;max-width:240px}td:not(:first-child){white-space:nowrap}
tr,article,footer,.info{break-inside:avoid}article{margin:26px 0 0 auto;width:64%}
aside{padding:5px 12px}aside:last-child{padding:13px 14px;margin-top:9px;background:#06786e;color:white;border-radius:8px;font-size:17px;font-weight:700}
p,footer{color:#557080;font-size:12px}p{margin:32px 0 25px}footer{border-top:1px solid #cfdbe3;padding-top:12px;letter-spacing:.4px}
td:first-child{white-space:pre-line}
td{font-size:13px;line-height:1.3;padding:8px 9px}
article{margin-top:16px}aside{padding:4px 12px}p{margin:19px 0 15px}
</style>
<header><div class="brand"><b>A</b>ARKELA</div><small>Bimbingan belajar</small></header>
<section><div><h1>${escape(title)}</h1>${escape(ref)}</div><strong>${escape(tag)}</strong></section>
<div class="info">${info.map(([k, v]) => '<div><small>' + escape(k) + '</small>' + escape(v) + '</div>').join('')}</div>
<table><thead><tr>${cells(headers, 'th')}</tr></thead><tbody>${rows.map((row) => '<tr>' + cells(row, 'td') + '</tr>').join('')}</tbody></table>
<article>${[...summary, [label, total]].map(([k, v]) => '<aside><span>' + escape(k) + '</span><span>' + rupiah(v) + '</span></aside>').join('')}</article>
<p>${escape(note)}</p><footer>Arkela Bimbel<span>Dokumen elektronik &nbsp; / &nbsp; IDR</span></footer></html>`;
}
async function render(html) {
  const form = new FormData();
  form.set('files', new Blob([html], { type: 'text/html' }), 'index.html');
  form.set('preferCssPageSize', 'true');
  form.set('printBackground', 'true');
  const response = await fetch(new URL('/forms/chromium/convert/html', process.env.GOTENBERG_URL || 'http://127.0.0.1:3900'), {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(20000),
    redirect: 'error',
  });
  if (!response.ok) throw errors.of('SERVICE_UNAVAILABLE', 'Gotenberg gagal mencetak PDF (' + response.status + ')');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.subarray(0, 5).toString() !== '%PDF-') throw errors.of('SERVICE_UNAVAILABLE', 'Dokumen PDF tidak valid');
  return bytes;
}
module.exports = { page, rupiah, date, render };
