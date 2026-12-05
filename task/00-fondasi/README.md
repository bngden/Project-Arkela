# 00 — Fondasi Bersama (SUDAH SELESAI — jangan dibuat ulang)

Fondasi ini dibuat sekali agar 9 service konsisten. Semua anggota (dan AI) **memakai**, bukan membuat versi baru.
Perubahan fondasi hanya lewat PR berlabel `fondasi` (lihat `CONTRIBUTING.md`).

## Isi fondasi

| Bagian | Lokasi | Status |
|---|---|---|
| Monorepo npm workspaces, ESLint, Prettier, EditorConfig | root | ✅ |
| Registry 9 service (nama, folder, port, DB, prefiks tugas) | `packages/contracts/src/services.js` | ✅ |
| Peran, izin, scope token layanan | `packages/contracts/src/roles.js` | ✅ |
| Katalog 38 event + penerbit + pelanggan + skema zod | `packages/contracts/src/events.js` | ✅ |
| Kode galat standar | `packages/contracts/src/errors.js` | ✅ |
| Mesin status (tenant, contract, session, invoice, payroll, job_order, lead, tutor, ticket) | `packages/contracts/src/statuses.js` | ✅ |
| Tabel routing gateway | `packages/contracts/src/gateway-routes.js` | ✅ |
| Bootstrap service (config → DB → migrasi → broker → consumer → outbox relay → job → HTTP) | `packages/common/src/bootstrap.js` | ✅ |
| JWT RS256 (sign/verify, JWKS) tanpa dependensi | `packages/common/src/auth/jwt.js` | ✅ |
| Middleware auth/peran/izin/token layanan/tenant | `packages/common/src/http/middleware/auth.js` | ✅ |
| Validasi zod, Idempotency-Key, galat standar, 501 penanda tugas | `packages/common/src/http/middleware/*` | ✅ |
| DB: pool, `withTenant` (RLS), `withSystem`, migrasi | `packages/common/src/db/*` | ✅ |
| Event: transactional outbox, relay, konsumen idempoten + retry + DLQ | `packages/common/src/events/*` | ✅ |
| Klien internal (token layanan, timeout, retry, circuit breaker) | `packages/common/src/clients/internal.js` | ✅ |
| API Gateway berjalan | `gateway/` | ✅ |
| Kerangka 9 service (semua endpoint PRD terdaftar → 501) | `services/*/src` | ✅ |
| Skema database 9 service + RLS + exclusion constraint anti-bentrok | `services/*/migrations` | ✅ (diuji di PostgreSQL 16) |
| Identity: login, refresh, logout, /me, JWKS, token layanan | `services/identity-service` | ✅ |
| Tenant: resolusi host/slug | `services/tenant-service` | ✅ |
| Docker Compose (infra + profil apps), init 9 database | `docker-compose.yml`, `infra/` | ✅ |
| Skrip: migrate, seed demo, generate-keys, check-structure | `scripts/` | ✅ |
| CI GitHub Actions (check, migrasi, lint, test) | `.github/workflows/ci.yml` | ✅ |
| Aturan AI & tim | `CLAUDE.md`, `services/*/CLAUDE.md`, `.claude/commands/` | ✅ |

## Keputusan desain fondasi

1. **Express.js 4 + CommonJS** di semua service (sesuai keputusan tim; dipakai di mata kuliah Web Service).
2. **Database per service** pada satu server PostgreSQL; tiap service punya pengguna DB sendiri (hak hanya atas DB-nya).
3. **RLS** dengan `app.current_tenant`; mode sistem `app.bypass_rls` hanya untuk job & relay.
4. **Event** lewat transactional outbox → RabbitMQ topic `arkela.events`; konsumen idempoten dengan `processed_events`;
   gagal 5x → `arkela.dlq`.
5. **Handler/endpoint belum dikerjakan** tidak menyebabkan crash: endpoint menjawab 501, event dicatat & dilewati, job tidak dijalankan.
6. **Token layanan** (client credentials) untuk `/internal/*`; gateway menolak path `/internal` dari luar.

## Cara menambah sesuatu ke fondasi

| Kebutuhan | Langkah |
|---|---|
| Event baru | Tambah ke `EVENTS`, `DATA_SCHEMAS`, `PRODUCERS`, `SUBSCRIPTIONS` → perbarui `task/*/03-events.md` terkait → `npm run check` |
| Kode galat baru | Tambah ke `ERROR_CODES` |
| Helper lintas service | Tambah ke `packages/common/src/...` + ekspor di `index.js` + uji di `packages/common/test` |
| Rute gateway baru | Tambah ke `GATEWAY_ROUTES` (urutan penting) + uji di `packages/contracts/test` |
