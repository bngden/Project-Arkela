#!/usr/bin/env node
'use strict';
// Penampung S3 mini untuk dev lokal: terima PUT/GET/HEAD objek di memori. Tanpa verifikasi tanda tangan.
// Dipakai saat MinIO tidak terpasang supaya check-in (unggah swafoto) bisa diuji. Jalankan: node scripts/dev-s3-stub.js [port]
const http = require('node:http');
const store = new Map();
const port = Number(process.argv[2] || process.env.PORT || 9000);

http.createServer((req, res) => {
  const key = new URL(req.url, 'http://x').pathname;
  if (req.method === 'PUT') {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      store.set(key, { body: Buffer.concat(chunks), type: req.headers['content-type'] || 'application/octet-stream' });
      res.writeHead(200, { ETag: '"stub"' }).end();
    });
    return;
  }
  if (req.method === 'GET' || req.method === 'HEAD') {
    if (key === '/minio/health/live') return res.writeHead(200).end('ok');
    const obj = store.get(key);
    if (!obj) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': obj.type, 'Content-Length': obj.body.length });
    return res.end(req.method === 'GET' ? obj.body : undefined);
  }
  res.writeHead(405).end();
}).listen(port, '127.0.0.1', () => console.log(`s3-stub di :${port}`));
