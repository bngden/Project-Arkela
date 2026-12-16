'use strict';


/**
 * Akses data modul "contracts" — CRM & Contract Service.
 * Hanya SQL berparameter ($1, $2, ...) terhadap tabel milik service ini (lihat migrations/).
 * Setiap fungsi menerima `client` sebagai argumen pertama. Tanpa logika bisnis.
 */
/**
 * Ambil nomor kontrak berikutnya. Pemanggil harus menjalankan fungsi ini di
 * transaksi tenant karena tabel sequence memakai RLS.
 */
async function nextContractCode(client, tenantId, branchCode, date) {
  const parsedDate = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(parsedDate.getTime())) throw new TypeError('Tanggal kode kontrak tidak valid.');
  const yymm = `${String(parsedDate.getUTCFullYear()).slice(-2)}${String(parsedDate.getUTCMonth() + 1).padStart(2, '0')}`;

  await client.query(
    `INSERT INTO contract_code_sequences (tenant_id, branch_code, yymm, last_number)
     VALUES ($1, $2, $3, 0)
     ON CONFLICT (tenant_id, branch_code, yymm) DO NOTHING`,
    [tenantId, branchCode, yymm],
  );
  const { rows } = await client.query(
    `SELECT last_number FROM contract_code_sequences
      WHERE tenant_id = $1 AND branch_code = $2 AND yymm = $3
      FOR UPDATE`,
    [tenantId, branchCode, yymm],
  );
  const nextNumber = Number(rows[0].last_number) + 1;
  if (nextNumber > 9999) throw new Error('Urutan kode kontrak untuk cabang dan bulan ini telah habis.');
  await client.query(
    `UPDATE contract_code_sequences SET last_number = $4
      WHERE tenant_id = $1 AND branch_code = $2 AND yymm = $3`,
    [tenantId, branchCode, yymm, nextNumber],
  );
  return `${branchCode}-${yymm}-${String(nextNumber).padStart(4, '0')}`;
}

module.exports = { nextContractCode };
