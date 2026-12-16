'use strict';

const { randomUUID } = require('node:crypto');
const { createInterface } = require('node:readline/promises');
const midtrans = require('../src/integrations/midtrans');

// BIL-25. Tes koneksi terpisah dari invoice dan pembayaran di database.
async function main() {
  process.env.MIDTRANS_PRODUCTION = 'false';
  const order_id = 'ARKELA-' + randomUUID();
  const { redirect_url } = await midtrans.createSnapTransaction({ order_id, gross_amount: 50000 });
  if (!URL.canParse(redirect_url) || new URL(redirect_url).origin !== 'https://app.sandbox.midtrans.com') {
    throw new Error('Tautan Snap Sandbox tidak valid.');
  }
  process.stdout.write('Pesanan uji Rp50.000 | ' + order_id + '\nBuka tautan Sandbox ini:\n' + redirect_url + '\n');
  const input = createInterface({ input: process.stdin, output: process.stdout });
  try {
    while (true) {
      const answer = await input.question('Setelah simulasi, tekan Enter untuk cek status atau ketik q untuk selesai. ');
      if (answer.trim().toLowerCase() === 'q') break;
      const result = await midtrans.getStatus(order_id);
      if (String(result.status_code) === '404') {
        process.stdout.write('Pilih metode pembayaran di halaman Snap dahulu.\n');
        continue;
      }
      if (result.order_id !== order_id || !/^50000(\.00)?$/.test(result.gross_amount)) {
        throw new Error('ID atau nominal transaksi tidak cocok.');
      }
      process.stdout.write('Status Midtrans Sandbox: ' + result.transaction_status + '\n');
      if (result.transaction_status !== 'pending') break;
    }
  } finally {
    input.close();
  }
}

main().catch((err) => {
  process.stderr.write(err.message + '\n');
  process.exitCode = 1;
});
