'use strict';

// BIL-03..07. Gateway dan router asli dengan identitas uji khusus proses ini.
const { generateKeyPairSync, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { setTimeout: wait } = require('node:timers/promises');
const { reconcile } = require('../src/modules/payments/payments.service');
const { pending } = require('../src/modules/payments/payments.repository');
const { buildGateway } = require('../../../gateway/src/app');
const { buildRouter } = require('../src/routes');
const { ROLES, TOKEN_TYPES } = require('@arkela/contracts');
const { loadConfig, createLogger, createDb, configureAuth, createServiceApp, signJwt } = require('@arkela/common');

async function listen(app) {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { url: 'http://127.0.0.1:' + server.address().port, close: () => server.close() };
}

async function main() {
  const config = loadConfig('billing');
  const [tid, family_id] = process.argv.slice(2);
  const sandbox = process.argv[4] === '--sandbox';
  if (sandbox) {
    if (!process.env.MIDTRANS_SERVER_KEY) throw new Error('Server Key Sandbox belum diisi.');
    process.env.MIDTRANS_PRODUCTION = 'false';
    process.env.ARKELA_SNAP_DEMO_TENANT = tid;
  }
  if (config.isProduction || !tid || !family_id || !['127.0.0.1', 'localhost'].includes(new URL(config.databaseUrl).hostname))
    throw new Error('Demo hanya untuk database lokal.');
  const tenant = { tenant_id: tid, slug: 'demo', status: 'active' };
  const logger = createLogger({ service: 'demo', level: 'silent' });
  const db = createDb(config.databaseUrl, { logger });
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const getKey = async () => publicKey;
  const token = signJwt(
    { sub: randomUUID(), tid, roles: [ROLES.OWNER], typ: TOKEN_TYPES.USER },
    { ...config.jwt, kid: 'demo', privateKey, expiresInSec: 90 },
  );
  configureAuth({ ...config.jwt, getKey });
  let billing, gateway;
  try {
    billing = await listen(createServiceApp({ config, logger, db, router: buildRouter({ db }) }));
    const app = buildGateway({
      logger,
      getKey,
      resolveTenant: async () => tenant,
      config: { jwt: config.jwt, serviceUrls: { billing: billing.url } },
    });
    // Gateway demo lokal menerima koneksi langsung tanpa reverse proxy.
    app.set('trust proxy', false);
    gateway = await listen(app);
    const post = async (path, body) => {
      const res = await fetch(gateway.url + '/api/v1/invoices' + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, 'Idempotency-Key': randomUUID() },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
      });
      const result = await res.json();
      if (!res.ok) throw new Error('Gateway ' + res.status + ' ' + result.error?.code + ' ' + (result.error?.message || ''));
      return result;
    };
    const { id } = await post('', {
      branch_id: randomUUID(),
      family_id,
      due_date: new Date(Date.now() + 604800000).toISOString().slice(0, 10),
    });
    await post('/' + id + '/items', { description: 'Demo belajar', type: 'package', quantity: 1, unit_price: 50000 });
    const invoice = await post('/' + id + '/issue', { branch_code: 'DEMO' });
    process.stdout.write(invoice.number + ' diterbitkan melalui Gateway lokal.\n');
    if (sandbox) {
      const tx = await db.withTenant(tid, (c) => pending(c, { tenant_id: tid, id }));
      if (!tx) throw new Error('Transaksi Snap tidak ditemukan.');
      process.stdout.write('Cek tombol Bayar Sekarang di Telegram. Gunakan simulator Sandbox. Biarkan terminal terbuka.\n');
      const deadline = Date.now() + 30 * 60 * 1000;
      while (Date.now() < deadline) {
        await wait(10000);
        let status;
        try {
          status = await reconcile(db, tid, tx.order_id);
        } catch (err) {
          if (err.name !== 'TimeoutError' && err.message !== 'fetch failed' && !/^Midtrans HTTP (429|5\d\d)/.test(err.message)) throw err;
          process.stdout.write('Koneksi Midtrans terganggu. Mencoba lagi.\n');
          continue;
        }
        if (status === 'pending') continue;
        if (status !== 'paid') throw new Error('Pembayaran tidak berhasil: ' + status);
        process.stdout.write('Midtrans terverifikasi. Invoice PAID dan kuitansi tersimpan.\n');
        return;
      }
      throw new Error('Batas tunggu 30 menit tercapai. Periksa transaksi di dashboard Sandbox.');
    }
    await post('/' + id + '/payments', { amount: 50000, paid_at: new Date().toISOString(), bank_name: 'SIMULASI' });
    process.stdout.write('Pelunasan contoh tersimpan. Menunggu RabbitMQ.\n');
  } finally {
    gateway?.close();
    billing?.close();
    await db.close();
  }
}
main().catch((err) => {
  process.stderr.write(err.message + '\n');
  process.exitCode = 1;
});
