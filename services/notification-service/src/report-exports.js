'use strict';

const XLSX = require('xlsx');
const { EVENTS } = require('@arkela/contracts');
const { enqueueEvent } = require('@arkela/common');
const { signed } = require('./documents/storage');

async function putObject(storage, key, body, contentType) {
  const response = await fetch(signed(storage, key, 'PUT'), {
    method: 'PUT',
    body,
    headers: { 'Content-Type': contentType },
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  });
  if (response.status === 404) {
    const bucket = await fetch(signed(storage, '', 'PUT'), { method: 'PUT', redirect: 'error', signal: AbortSignal.timeout(12000) });
    if (!bucket.ok && bucket.status !== 409) throw new Error('Bucket report tidak tersedia');
    const retry = await fetch(signed(storage, key, 'PUT'), {
      method: 'PUT',
      body,
      headers: { 'Content-Type': contentType },
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
    if (!retry.ok) throw new Error('Penyimpanan laporan gagal');
  } else if (!response.ok) throw new Error('Penyimpanan laporan gagal');
}

module.exports = async ({ db, config, logger }) => {
  const { rows } = await db.withSystem((c) =>
    c.query("SELECT tenant_id,id,report_type,params,format FROM report_exports WHERE status='queued' ORDER BY created_at LIMIT 25"),
  );
  for (const exportRow of rows) {
    await db.withTenant(exportRow.tenant_id, async (c) => {
      try {
        await c.query("UPDATE report_exports SET status='running' WHERE tenant_id=$1 AND id=$2", [
          exportRow.tenant_id,
          exportRow.id,
        ]);
        const snapshot = await c.query(
          `SELECT data FROM report_snapshots WHERE tenant_id=$1 AND report_type=$2 AND period=$3
           AND ($4::uuid IS NULL OR branch_id=$4) ORDER BY generated_at DESC LIMIT 1`,
          [exportRow.tenant_id, exportRow.report_type, exportRow.params.period, exportRow.params.branch_id || null],
        );
        const data = snapshot.rows[0]?.data || [];
        const key =
          'tenants/' +
          exportRow.tenant_id +
          '/reports/' +
          exportRow.id +
          '.' +
          exportRow.format;
        if (exportRow.format === 'xlsx') {
          const sheet = XLSX.utils.json_to_sheet(Array.isArray(data) ? data : [data]);
          const book = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(book, sheet, 'Laporan');
          const body = XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
          await putObject(config.storage, key, body, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        } else {
          const html =
            '<!doctype html><html><body><h1>Laporan ' +
            exportRow.report_type +
            '</h1><pre>' +
            JSON.stringify(data).replace(/&/g, '&amp;').replace(/</g, '&lt;') +
            '</pre></body></html>';
          const form = new FormData();
          form.set('files', new Blob([html], { type: 'text/html' }), 'index.html');
          const gotenberg = process.env.GOTENBERG_URL || 'http://127.0.0.1:3900';
          const response = await fetch(gotenberg + '/forms/chromium/convert/html', {
            method: 'POST',
            body: form,
            signal: AbortSignal.timeout(12000),
          });
          if (!response.ok) throw new Error('Gotenberg gagal membuat PDF');
          await putObject(config.storage, key, Buffer.from(await response.arrayBuffer()), 'application/pdf');
        }
        await c.query(
          "UPDATE report_exports SET status='done',file_key=$3,finished_at=now() WHERE tenant_id=$1 AND id=$2",
          [exportRow.tenant_id, exportRow.id, key],
        );
        await enqueueEvent(c, {
          producer: 'notification',
          tenantId: exportRow.tenant_id,
          type: EVENTS.REPORT_GENERATED,
          data: { report_id: exportRow.id, report_type: exportRow.report_type, period: exportRow.params.period },
        });
      } catch (err) {
        await c.query("UPDATE report_exports SET status='failed',finished_at=now() WHERE tenant_id=$1 AND id=$2", [
          exportRow.tenant_id,
          exportRow.id,
        ]);
        logger.warn({ export_id: exportRow.id, error: err.message }, 'Ekspor laporan gagal');
      }
    });
  }
};
