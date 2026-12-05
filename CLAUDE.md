# CLAUDE.md — Aturan Kerja Repo Arkela Microservices

Berkas ini dibaca otomatis oleh Claude Code (dan berlaku juga untuk AI/agen lain serta manusia).
**Baca seluruh berkas ini sebelum mengubah apa pun.** Setiap folder service juga punya `CLAUDE.md` sendiri.

## 1. Gambaran proyek

Arkela adalah platform SaaS manajemen bimbel hybrid. Arsitekturnya: **API Gateway + tepat 9 microservice inti**,
semuanya Node.js 20 + **Express.js**, PostgreSQL (database per service), RabbitMQ (event), Redis, MinIO.

| # | Service | Folder | Port | Database | PRD |
|---|---|---|---|---|---|
| - | API Gateway (infrastruktur) | `gateway/` | 8080 | - | `task/01-api-gateway/` |
| 1 | Identity & Access | `services/identity-service` | 3001 | `identity_db` | `task/02-identity-service/` |
| 2 | Tenant & Subscription | `services/tenant-service` | 3002 | `tenant_db` | `task/03-tenant-service/` |
| 3 | User & Master Data | `services/masterdata-service` | 3003 | `masterdata_db` | `task/04-masterdata-service/` |
| 4 | CRM & Contract | `services/contract-service` | 3004 | `contract_db` | `task/05-contract-service/` |
| 5 | Scheduling | `services/scheduling-service` | 3005 | `scheduling_db` | `task/06-scheduling-service/` |
| 6 | Attendance & Session | `services/attendance-service` | 3006 | `attendance_db` | `task/07-attendance-service/` |
| 7 | Billing & Payment | `services/billing-service` | 3007 | `billing_db` | `task/08-billing-service/` |
| 8 | Payroll | `services/payroll-service` | 3008 | `payroll_db` | `task/09-payroll-service/` |
| 9 | Notification & Reporting | `services/notification-service` | 3009 | `notification_db` | `task/10-notification-service/` |

Dokumen acuan: `docs/arsitektur/Dokumen_Proyek_Arsitektur_Microservices_Arkela.pdf`.

## 2. Alur kerja wajib sebelum menulis kode

1. Tentukan service yang dikerjakan, lalu baca `task/<NN>-<service>/PRD.md` dan `05-tugas.md`.
2. Ambil **satu ID tugas** (mis. `SCH-14`). Cari ID itu di kode: `grep -rn "SCH-14" services/`.
3. Baca spesifikasinya di `02-api.md` / `03-events.md` / `04-aturan-bisnis.md`.
4. Periksa apakah yang kamu butuhkan **sudah ada** (lihat bagian 4). Jika sudah ada, PAKAI.
5. Kerjakan hanya di folder service tersebut. Setelah selesai: `npm run verify`, lalu ubah status tugas di `05-tugas.md`.

## 3. Aturan anti-duplikasi & anti-bentrok (WAJIB)

1. **Jangan membuat ulang fondasi.** Express app, koneksi DB, migrasi runner, broker, outbox, auth JWT, validasi,
   idempotensi, klien HTTP internal, logger, dan format galat SUDAH ADA di `packages/common`.
2. **Satu sumber kebenaran** ada di `packages/contracts`: nama/port/database service, peran & izin, nama event +
   penerbit + pelanggan + skema payload, kode galat, mesin status, dan tabel routing gateway.
   Jangan menulis string event (`'session.reported'`), port (`3005`), atau nama database secara manual.
3. **Batas service:** sebuah service hanya mengubah folder miliknya. Dilarang mengimpor kode service lain,
   membaca/menulis database service lain, atau memakai `pg`/`amqplib`/`express()` secara langsung.
   Data milik service lain diambil lewat **klien internal** (`deps.internal.get('scheduling', '/internal/...')`) atau **event**.
4. **Rute sudah final.** Semua endpoint PRD sudah terdaftar di `src/modules/*/*.routes.js` dengan middleware akses yang
   benar dan merespons 501 sampai dikerjakan. Isi handler-nya; jangan membuat rute baru dengan path berbeda.
5. **Skema DB sudah final.** Tabel ada di `migrations/002_schema.sql`. Jangan mengedit migrasi yang sudah di-merge;
   perubahan = berkas baru `003_<deskripsi>.sql` di service tersebut.
6. **Event:** terbitkan hanya dengan `enqueueEvent(client, { producer, type: EVENTS.X, ... })` di dalam transaksi yang
   sama dengan perubahan data. Konsumsi hanya lewat `src/events/handlers.js` sesuai `SUBSCRIPTIONS`.
   Menambah/mengubah event = ubah `packages/contracts/src/events.js` lewat PR fondasi (lihat bagian 6).
7. **Tenant:** `tenant_id` selalu dari `req.tenantId` (token/gateway), tidak pernah dari body. Tabel ber-RLS wajib
   diakses via `db.withTenant(req.tenantId, fn)`. `db.withSystem()` hanya untuk job/cron.
8. **Galat:** lempar `AppError('<KODE>')` / `errors.*`; kode baru ditambahkan di `packages/contracts/src/errors.js`.
9. **Status:** setiap perubahan status entitas divalidasi `assertTransition('<mesin>', from, to)`.
10. `npm run check` memeriksa aturan di atas secara otomatis dan dijalankan di CI. PR yang gagal tidak boleh di-merge.

## 4. Peta fondasi yang SUDAH ADA (jangan dibuat lagi)

| Kebutuhan | Pakai | Lokasi |
|---|---|---|
| Menyalakan service | `bootstrapService()` | `packages/common/src/bootstrap.js` |
| Aplikasi Express + /health + /ready | `createServiceApp()` | `packages/common/src/http/createApp.js` |
| Verifikasi JWT, peran, izin, token layanan | `authenticate()`, `requireRoles()`, `requirePermission()`, `requireService()`, `requireTenant()`, `tenantFromGateway()`, `branchScope()` | `packages/common/src/http/middleware/auth.js` |
| Validasi input zod | `validate({ body, query, params })` → `req.valid` | `.../middleware/validate.js` |
| Header Idempotency-Key | `idempotent()` | `.../middleware/idempotency.js` |
| Penanda belum dikerjakan | `notImplemented(id)`, `notImplementedHandler(id)`, `notImplementedJob(id)` | `.../middleware/notImplemented.js` |
| Galat standar | `AppError`, `errors.*` | `packages/common/src/errors.js` |
| Handler async | `asyncHandler()` | `.../middleware/asyncHandler.js` |
| Database & transaksi tenant | `deps.db.query / withTenant / withTransaction / withSystem` | `packages/common/src/db/index.js` |
| Migrasi | `runMigrations()` (otomatis saat start) / `npm run migrate` | `packages/common/src/db/migrate.js` |
| Terbitkan event | `enqueueEvent()` | `packages/common/src/events/outbox.js` |
| Konsumsi event idempoten | otomatis dari `src/events/handlers.js` | `packages/common/src/events/broker.js` |
| Panggil service lain | `deps.internal.get/post/patch(target, path, opts)` | `packages/common/src/clients/internal.js` |
| Job terjadwal | `src/jobs.js` → `startJobs()` | `packages/common/src/jobs.js` |
| ID, hash, token acak, perbandingan aman | `uuidv7()`, `sha256()`, `randomToken()`, `safeEqual()` | `packages/common/src/ids.js` |
| Logger JSON | `deps.logger`, `req.log` | `packages/common/src/logger.js` |
| Redis (token_version, cache) | `getRedis()`, `REDIS_KEYS` | `packages/common/src/redis.js` |
| Nama service/port/DB | `SERVICES`, `getService()` | `packages/contracts/src/services.js` |
| Event + skema | `EVENTS`, `SUBSCRIPTIONS`, `PRODUCERS`, `validateEvent()` | `packages/contracts/src/events.js` |
| Peran & izin | `ROLES`, `PERMISSIONS`, `SERVICE_SCOPES`, `TENANT_USERS`, `STAFF` | `packages/contracts/src/roles.js` |
| Mesin status | `assertTransition()`, `canTransition()` | `packages/contracts/src/statuses.js` |
| Kode galat | `ERROR_CODES` | `packages/contracts/src/errors.js` |

Contoh implementasi lengkap yang bisa ditiru: `services/identity-service/src/modules/auth/` (login, refresh, logout)
dan `services/tenant-service/src/modules/internal/` (resolusi tenant).

## 5. Pola kode per modul

```
src/modules/<modul>/
  <modul>.routes.js      path + middleware (sudah ada) → ganti notImplemented('<ID>') dengan ctl.<fungsi>
  <modul>.schemas.js     skema zod
  <modul>.controller.js  HTTP saja: req.valid → service → res.json (pakai asyncHandler)
  <modul>.service.js     aturan bisnis + db.withTenant + assertTransition + enqueueEvent
  <modul>.repository.js  SQL berparameter, menerima `client`
```

Gaya: CommonJS (`require`), `'use strict'`, 2 spasi, kutip tunggal, nama tabel/kolom/field JSON `snake_case`,
fungsi `camelCase`, uang `bigint` Rupiah, waktu ISO-8601 UTC. Komentar & pesan galat berbahasa Indonesia.

## 6. Mengubah fondasi (`packages/`, `gateway/`, `docker-compose.yml`, `infra/`)

Fondasi dipakai semua orang. Perubahan hanya lewat PR terpisah berlabel `fondasi`, disetujui minimal 1 anggota lain,
dan tidak dicampur dengan PR service. Jika kamu (AI) merasa fondasi perlu diubah: **jangan ubah**, tulis usulan di
`task/<service>/CATATAN.md` dan beri tahu pengguna.

## 7. Perintah penting

```bash
npm run setup        # install + kunci JWT + .env
npm run infra:up     # postgres, rabbitmq, redis, minio (docker)
npm run migrate      # migrasi semua service
npm run seed         # tenant demo + akun demo
npm run dev          # gateway + 9 service sekaligus
npm run verify       # check + lint + test (wajib sebelum PR)
```

## 8. Yang tidak boleh dilakukan AI

- Membuat ulang file/fungsi yang sudah ada di tabel bagian 4, atau membuat "versi kedua" (mis. `db2.js`, `utils/auth.js`).
- Menambah service ke-10, memecah/menggabungkan service, atau mengganti framework (tetap Express.js).
- Mengubah file di luar folder service yang sedang dikerjakan tanpa diminta.
- Membaca atau menulis `.env` dan `infra/keys/` (berisi rahasia).
- Menandai tugas ✅ tanpa uji yang lulus.
