'use strict';
/**
 * Membangun gateway/openapi.json dari tabel endpoint task/<NN>-*-service/02-api.md
 * dan tabel rute gateway (packages/contracts). Jalankan: npm run docs:openapi
 * Endpoint /internal/* tidak dimasukkan (tidak pernah diteruskan gateway).
 */
const fs = require('node:fs');
const path = require('node:path');
const { matchGatewayRoute } = require('../packages/contracts');

const root = path.resolve(__dirname, '..');
const taskDir = path.join(root, 'task');
const TAGS = {
  identity: 'Identity', tenant: 'Tenant', masterdata: 'Master Data', contract: 'CRM & Contract',
  scheduling: 'Scheduling', attendance: 'Attendance', billing: 'Billing', payroll: 'Payroll', notification: 'Notification',
};
const paths = {};
let total = 0;

for (const dir of fs.readdirSync(taskDir).filter((d) => /^\d+-.+-service$/.test(d))) {
  const file = path.join(taskDir, dir, '02-api.md');
  if (!fs.existsSync(file)) continue;
  const md = fs.readFileSync(file, 'utf8');
  const titles = {};
  const details = {};
  const sections = md.split(/^## /m).slice(1);
  for (const s of sections) {
    const m = s.match(/^([A-Z]+-\d+) — (.+)/);
    if (!m) continue;
    titles[m[1]] = m[2].trim();
    details[m[1]] = s.split('\n').slice(1).join('\n').trim();
  }
  const rows = md.matchAll(/^\| ([A-Z]+-\d+) \| (GET|POST|PUT|PATCH|DELETE) \| `([^`]+)` \| ([^|]*)\| ([^|]*)\| ([^|]*)\|/gm);
  for (const [, id, method, p, akses, idem, status] of rows) {
    if (p.startsWith('/internal')) continue;
    const route = matchGatewayRoute(p.replace(/:([A-Za-z_]+)/g, 'x'));
    if (!route) continue;
    const oaPath = p.replace(/:([A-Za-z_]+)/g, '{$1}');
    const params = [...p.matchAll(/:([A-Za-z_]+)/g)].map((m) => ({ name: m[1], in: 'path', required: true, schema: { type: 'string' } }));
    if (method === 'GET' && !params.length) {
      params.push({ name: 'cursor', in: 'query', schema: { type: 'string' } }, { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } });
    }
    if (idem.trim() === 'Ya') params.push({ name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string' } });
    const isPublic = route.access === 'public';
    const op = {
      tags: [TAGS[route.service]],
      summary: `${id} — ${titles[id] || ''}`.trim(),
      description: `**Akses:** ${akses.trim()}  \n**Status implementasi:** ${status.trim()}\n\n${details[id] || ''}`.trim(),
      parameters: params,
      responses: { 200: { description: 'Berhasil' }, 401: { description: 'Token tidak ada/tidak valid' }, 403: { description: 'Tidak punya akses' }, 501: { description: 'Belum diimplementasikan' } },
    };
    if (isPublic) op.security = [];
    if (['POST', 'PUT', 'PATCH'].includes(method)) {
      op.requestBody = { content: { 'application/json': { schema: { type: 'object' } } } };
    }
    paths[oaPath] = paths[oaPath] || {};
    paths[oaPath][method.toLowerCase()] = op;
    total += 1;
  }
}

const spec = {
  openapi: '3.0.3',
  info: {
    title: 'Arkela API Gateway',
    version: '1.0.0',
    description: 'Dokumentasi interaktif (hanya mode development). Dibangkitkan dari task/*/02-api.md. '
      + 'Langkah: panggil `POST /api/v1/auth/login`, salin `access_token`, klik **Authorize**, isi token dan `X-Tenant-Slug` (mis. `demo`).',
  },
  servers: [{ url: '/' }],
  tags: Object.values(TAGS).map((name) => ({ name })),
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      tenantSlug: { type: 'apiKey', in: 'header', name: 'X-Tenant-Slug', description: 'Hanya dipakai mode development, mis. demo' },
    },
  },
  security: [{ bearerAuth: [], tenantSlug: [] }],
  paths,
};
fs.writeFileSync(path.join(root, 'gateway', 'openapi.json'), `${JSON.stringify(spec, null, 2)}\n`);
console.log(`gateway/openapi.json: ${total} operasi, ${Object.keys(paths).length} path`);
