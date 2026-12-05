# Arkela Microservices

Platform SaaS manajemen bimbingan belajar hybrid multi-cabang: **API Gateway + 9 microservice** berbasis **Express.js**.
Repo ini adalah **fondasi awal**: struktur, kontrak bersama, keamanan, database, event, dan kerangka semua endpoint
sudah siap; tim tinggal mengerjakan logika tiap service sesuai PRD di folder [`task/`](task/README.md).

> Untuk AI/agen dan anggota tim: baca [`CLAUDE.md`](CLAUDE.md) sebelum mengubah apa pun.

## Arsitektur singkat

```
Klien (Konsol, Aplikasi Lembaga, PWA Tentor, Portal Keluarga, Web Profil)
        │ HTTPS
        ▼
  API Gateway :8080 ── validasi JWT, resolusi tenant, RBAC rute, rate limit, routing
        │ REST
        ▼
  9 service Express ── masing-masing punya database PostgreSQL sendiri
        │ event (outbox → RabbitMQ exchange "arkela.events")
        ▼
  Konsumen event idempoten di service lain
```

| Service | Port | Database | Status fondasi |
|---|---|---|---|
| API Gateway | 8080 | - | ✅ Berjalan (routing, JWT, tenant, rate limit) |
| Identity & Access | 3001 | identity_db | ✅ Login, refresh, logout, /me, JWKS, token layanan · ⬜ OTP, magic link, kelola staf |
| Tenant & Subscription | 3002 | tenant_db | ✅ Resolusi tenant · ⬜ lainnya |
| User & Master Data | 3003 | masterdata_db | ⬜ Kerangka + skema siap |
| CRM & Contract | 3004 | contract_db | ⬜ Kerangka + skema siap |
| Scheduling | 3005 | scheduling_db | ⬜ Kerangka + skema siap (anti-bentrok di DB) |
| Attendance & Session | 3006 | attendance_db | ⬜ Kerangka + skema siap |
| Billing & Payment | 3007 | billing_db | ⬜ Kerangka + skema siap |
| Payroll | 3008 | payroll_db | ⬜ Kerangka + skema siap |
| Notification & Reporting | 3009 | notification_db | ⬜ Kerangka + skema siap |

## Prasyarat

- Node.js 20 LTS (lihat `.nvmrc`) dan npm 10
- Docker Desktop / Docker Engine + Compose v2

## Menjalankan pertama kali

```bash
git clone <url-repo> arkela-microservices && cd arkela-microservices
npm run setup          # npm install + kunci JWT dev + salin .env.example → .env
npm run infra:up       # PostgreSQL(PostGIS), RabbitMQ, Redis, MinIO
npm run migrate        # buat tabel di 9 database
npm run seed           # tenant "demo" + akun demo
npm run dev            # gateway + 9 service (log berwarna per service)
```

Coba login lewat gateway (tenant dipilih dengan header `X-Tenant-Slug` saat development):

```bash
curl -s -X POST http://localhost:8080/api/v1/auth/login \
  -H 'Content-Type: application/json' -H 'X-Tenant-Slug: demo' \
  -d '{"email":"owner@demo.arkela.local","password":"Owner#12345"}'
```

Endpoint yang belum dikerjakan menjawab `501 NOT_IMPLEMENTED` beserta ID tugasnya. Contoh request lain ada di
[`docs/api-examples.http`](docs/api-examples.http). Konsol RabbitMQ: http://localhost:15672 (arkela / arkela_dev),
MinIO: http://localhost:9001 (arkela / arkela_dev_secret).

Menjalankan semuanya di Docker: `docker compose --profile apps up -d --build`.

## Struktur repo

```
.
├── CLAUDE.md                 aturan kerja AI & tim (anti-duplikasi, batas service)
├── task/                     PRD per service (01 gateway … 10 notification, 99 uji e2e)
├── docs/                     dokumen arsitektur (PDF + diagram), konvensi, katalog event, contoh request
├── packages/
│   ├── contracts/            SUMBER KEBENARAN: registry service, event, peran, galat, status, routing
│   └── common/               fondasi Express: bootstrap, auth JWT, DB/RLS, outbox, konsumen, klien internal
├── gateway/                  API Gateway (infrastruktur)
├── services/                 9 microservice (struktur identik)
│   └── <nama>-service/
│       ├── CLAUDE.md, README.md
│       ├── migrations/       001_base.sql (teknis) · 002_schema.sql (domain)
│       ├── src/              index.js · routes.js · modules/* · events/handlers.js · jobs.js
│       └── test/
├── scripts/                  migrate, seed, generate-keys, check-structure
├── infra/                    init PostgreSQL, folder kunci JWT (diabaikan git)
├── docker/Dockerfile         satu Dockerfile untuk semua workspace
└── docker-compose.yml
```

## Pembagian kerja

Lihat [`task/README.md`](task/README.md) untuk urutan pengerjaan, ketergantungan antar service, dan tabel penanggung jawab.
Alur Git dan aturan PR ada di [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Menjalankan gateway + 9 service (auto-reload) |
| `npm run dev:scheduling` | Menjalankan satu service |
| `npm run migrate` / `npm run seed` | Migrasi semua DB / data demo |
| `npm run check` | Pemeriksa konsistensi (batas service, event, port, ID tugas) |
| `npm run lint` / `npm test` | ESLint / uji semua workspace |
| `npm run verify` | check + lint + test (wajib sebelum PR) |
