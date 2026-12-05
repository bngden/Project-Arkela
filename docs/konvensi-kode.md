# Konvensi Kode & Contoh Pola

Semua contoh memakai fondasi yang sudah ada. Salin polanya; jangan membuat helper baru.
Contoh nyata yang sudah berjalan: `services/identity-service/src/modules/auth/`.

## 1. Endpoint lengkap (contoh CRM-02 `GET /api/v1/leads`)

**leads.schemas.js**

```js
'use strict';
const { z } = require('zod');

const listQuery = z.object({
  status: z.enum(['new', 'contacted', 'trial', 'negotiation', 'converted', 'lost']).optional(),
  branch_id: z.string().uuid().optional(),
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

module.exports = { listQuery };
```

**leads.repository.js** — SQL berparameter, menerima `client`

```js
'use strict';

async function listLeads(client, { status, branchIds, cursor, limit }) {
  const { rows } = await client.query(
    `SELECT id, parent_name, phone, source, status, branch_id, created_at
       FROM leads
      WHERE ($1::text IS NULL OR status = $1)
        AND ($2::uuid[] IS NULL OR branch_id = ANY($2))
        AND ($3::uuid IS NULL OR id < $3)
      ORDER BY id DESC
      LIMIT $4`,
    [status || null, branchIds, cursor || null, limit + 1],
  );
  return rows;
}

module.exports = { listLeads };
```

**leads.service.js** — transaksi tenant (RLS aktif)

```js
'use strict';
const repo = require('./leads.repository');

function createLeadsService({ db }) {
  return {
    async list(tenantId, { branchIds, ...q }) {
      return db.withTenant(tenantId, async (client) => {
        const rows = await repo.listLeads(client, { ...q, branchIds });
        const hasMore = rows.length > q.limit;
        const data = rows.slice(0, q.limit);
        return { data, next_cursor: hasMore ? data[data.length - 1].id : null };
      });
    },
  };
}

module.exports = { createLeadsService };
```

**leads.controller.js** — HTTP saja

```js
'use strict';
const { asyncHandler, branchScope } = require('@arkela/common');

function createLeadsController(service) {
  return {
    list: asyncHandler(async (req, res) => {
      const branchIds = branchScope(req); // null untuk Owner, daftar cabang untuk Admin
      const q = req.valid.query;
      res.json(await service.list(req.tenantId, { ...q, branchIds: q.branch_id ? [q.branch_id] : branchIds }));
    }),
  };
}

module.exports = { createLeadsController };
```

**leads.routes.js** — path & middleware TIDAK diubah; hanya `notImplemented(...)` yang diganti

```js
module.exports = function leadsRoutes(deps) {
  const r = Router();
  const ctl = createLeadsController(createLeadsService({ db: deps.db }));
  // CRM-02 — Papan kanban prospek
  r.get('/api/v1/leads', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(),
    validate({ query: schemas.listQuery }), ctl.list);
  ...
};
```

## 2. Menulis data + menerbitkan event (satu transaksi)

```js
const { EVENTS, assertTransition } = require('@arkela/contracts');
const { enqueueEvent, errors } = require('@arkela/common');

async function cancelContract({ db }, { tenantId, userId, requestId, contractId, reason }) {
  return db.withTenant(tenantId, async (client) => {
    const c = await repo.findForUpdate(client, contractId);          // SELECT ... FOR UPDATE
    if (!c) throw errors.notFound('Kontrak');
    assertTransition('contract', c.status, 'cancelled');             // INVALID_STATE_TRANSITION bila tidak sah
    await repo.updateStatus(client, contractId, 'cancelled', reason, userId);
    await enqueueEvent(client, {
      producer: 'contract', type: EVENTS.CONTRACT_CANCELLED, tenantId, requestId,
      data: { contract_id: contractId, reason },
    });
  });
}
```

`requestId` diambil dari `req.id`, `userId` dari `req.auth.userId`.

## 3. Handler event (konsumen)

```js
// services/billing-service/src/events/handlers.js
[EVENTS.SESSION_REPORTED]: async (event, { client, logger }) => {
  // client sudah di dalam transaksi + konteks tenant event; idempotensi sudah dijamin fondasi
  for (const s of event.data.students) {
    if (!['present', 'absent'].includes(s.attendance)) continue;
    await quotaRepo.debit(client, { contractId: event.data.contract_id, studentId: s.student_id, sessionId: event.data.session_id });
  }
  logger.info('kuota dipotong');
},
```

Bila handler melempar error, event dicoba ulang 5 kali (1, 2, 4, 8, 16 detik) lalu masuk `arkela.dlq`.

## 4. Memanggil service lain

```js
// di service: deps.internal (bootstrap) atau req.app.locals.internal
const session = await deps.internal.get('scheduling', `/internal/sessions/${id}`, { tenantId: req.tenantId, requestId: req.id });
```

Galat dari service lain diteruskan dengan kode aslinya (mis. `NOT_FOUND`); service mati → `SERVICE_UNAVAILABLE`.

## 5. Job terjadwal

```js
// src/jobs.js
{ name: 'expire-job-orders', everyMs: 15 * 60_000, taskId: 'SCH-33', run: async ({ db, logger }) => {
  await db.withSystem(async (client) => {
    const { rowCount } = await client.query("UPDATE job_orders SET status = 'expired' WHERE status = 'open' AND apply_deadline < now()");
    if (rowCount) logger.info({ rowCount }, 'tiket kedaluwarsa');
  });
} },
```

## 6. Uji

- Uji unit fungsi murni (mis. pembangkit sesi, perhitungan honor) dengan `node:test`.
- Uji HTTP dengan `supertest` terhadap `createServiceApp({ config, logger, db, router })` memakai database uji.
- Setiap endpoint tenant wajib punya uji isolasi: token tenant lain tidak dapat membaca/mengubah data.

## 7. Penamaan

| Hal | Aturan | Contoh |
|---|---|---|
| Tabel & kolom | `snake_case`, tabel jamak | `session_reports.submitted_at` |
| Field JSON | `snake_case` | `{ "next_cursor": null }` |
| File | `<modul>.<lapisan>.js` | `sessions.service.js` |
| Fungsi | `camelCase`, kata kerja | `findForUpdate`, `issueInvoice` |
| Kode galat | `UPPER_SNAKE` dari `ERROR_CODES` | `SCHEDULE_CONFLICT` |
| Migrasi | `NNN_deskripsi.sql` | `003_add_session_notes.sql` |
| ID tugas | `<PREFIKS>-<nomor>` | `SCH-14` |
