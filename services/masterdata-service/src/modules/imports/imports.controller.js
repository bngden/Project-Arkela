'use strict';

const Busboy = require('busboy');
const { asyncHandler, errors } = require('@arkela/common');
const { MAX_FILE_BYTES, uploadFields } = require('./imports.schemas');

const bad = (path, message) => errors.validation({ issues: [{ in: 'body', path, message }] });

/** Membaca multipart/form-data: satu berkas "file" (maks. MAX_FILE_BYTES) + field teks "type". */
function readUpload(req) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.toLowerCase().startsWith('multipart/form-data')) return reject(bad('file', 'Gunakan multipart/form-data dengan field "file".'));
    const fields = {};
    const chunks = [];
    let hasFile = false;
    let tooLarge = false;
    let busboy;
    try {
      busboy = Busboy({ headers: req.headers, limits: { files: 1, fileSize: MAX_FILE_BYTES, fields: 5 } });
    } catch {
      return reject(bad('file', 'Permintaan multipart tidak valid.'));
    }
    busboy.on('field', (name, value) => { fields[name] = value; });
    busboy.on('file', (name, stream) => {
      if (name !== 'file') return stream.resume();
      hasFile = true;
      stream.on('data', (c) => chunks.push(c));
      stream.on('limit', () => { tooLarge = true; });
    });
    busboy.on('error', () => reject(bad('file', 'Permintaan multipart tidak valid.')));
    busboy.on('close', () => {
      if (!hasFile) return reject(bad('file', 'Berkas XLSX wajib diunggah pada field "file".'));
      if (tooLarge) return reject(bad('file', `Ukuran berkas maksimal ${MAX_FILE_BYTES / 1024 / 1024} MB.`));
      resolve({ fields, buffer: Buffer.concat(chunks) });
    });
    req.pipe(busboy);
  });
}

/** Lapisan HTTP modul "imports" — User & Master Data Service. */
function createImportsController(service) {
  return {
    upload: asyncHandler(async (req, res) => {
      const { fields, buffer } = await readUpload(req);
      const parsed = uploadFields.safeParse(fields);
      if (!parsed.success) throw errors.validation({ issues: parsed.error.issues.map((i) => ({ in: 'body', path: i.path.join('.'), message: i.message })) });
      res.status(201).json(await service.upload({ tenantId: req.tenantId, userId: req.auth.userId, type: parsed.data.type, buffer }));
    }),
    confirm: asyncHandler(async (req, res) => {
      const { job } = await service.confirm({ tenantId: req.tenantId, id: req.valid.params.id, requestId: req.id });
      res.status(202).json(job);
    }),
  };
}

module.exports = { createImportsController };
