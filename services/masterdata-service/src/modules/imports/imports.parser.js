'use strict';

const ExcelJS = require('exceljs');
const { errors } = require('@arkela/common');
const { MAX_ROWS, COLUMNS, REQUIRED_COLUMNS } = require('./imports.schemas');

const fileError = (message) => errors.validation({ issues: [{ in: 'body', path: 'file', message }] });

/** Nilai sel exceljs bisa objek (rich text, rumus, hyperlink, tanggal) -> teks / tanggal ISO sederhana. */
function cellValue(v) {
  if (v === null || v === undefined) return undefined;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) return v.richText.map((p) => p.text).join('');
    if (v.result !== undefined) return cellValue(v.result);
    if (v.text !== undefined) return String(v.text);
    return undefined;
  }
  return v;
}

/**
 * Membaca lembar pertama XLSX menjadi [{ row, data }] (row = nomor baris di Excel). Baris kosong dilewati.
 * Melempar 422 bila bukan XLSX valid, kolom wajib hilang, kosong, atau baris data > MAX_ROWS.
 */
async function parseWorkbook(buffer) {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer);
  } catch {
    throw fileError('Berkas bukan XLSX yang valid.');
  }
  const sheet = wb.worksheets[0];
  if (!sheet) throw fileError('Berkas tidak berisi lembar kerja.');

  const headers = {};
  sheet.getRow(1).eachCell((cell, col) => {
    const name = String(cellValue(cell.value) ?? '').trim().toLowerCase();
    if (COLUMNS.includes(name)) headers[col] = name;
  });
  const missing = REQUIRED_COLUMNS.filter((c) => !Object.values(headers).includes(c));
  if (missing.length) throw fileError(`Kolom wajib tidak ditemukan: ${missing.join(', ')}.`);

  const rows = [];
  for (let r = 2; r <= sheet.rowCount; r += 1) {
    const data = {};
    let any = false;
    sheet.getRow(r).eachCell({ includeEmpty: false }, (cell, col) => {
      if (!headers[col]) return;
      const v = cellValue(cell.value);
      if (v !== undefined && String(v).trim() !== '') {
        data[headers[col]] = v;
        any = true;
      }
    });
    if (!any) continue;
    rows.push({ row: r, data });
    if (rows.length > MAX_ROWS) throw fileError(`Maksimal ${MAX_ROWS} baris data per impor.`);
  }
  if (!rows.length) throw fileError('Berkas tidak berisi baris data.');
  return rows;
}

module.exports = { parseWorkbook };
