# Tenant & Subscription Service

Mengelola siklus hidup tenant (lembaga), paket langganan dan batasnya, penagihan langganan Arkela ke tenant, cabang dan ruangan, kebijakan operasional, feature flag, konten Web Company Profile, serta resolusi host ke tenant untuk API Gateway.

| Atribut | Nilai |
|---|---|
| Folder | `services/tenant-service` |
| Paket npm | `@arkela/tenant-service` |
| Port | `3002` |
| Database | `tenant_db` (pengguna `tenant_svc`) |
| Queue event | `tenant.events` |
| PRD | [`task/03-tenant-service/`](../../task/03-tenant-service/PRD.md) |
| Prefiks ID tugas | `TNT-xx` |

## Menjalankan

```bash
# dari root repo, setelah `docker compose up -d postgres rabbitmq redis minio`
npm run dev -w @arkela/tenant-service
npm run migrate -w @arkela/tenant-service   # migrasi juga otomatis dijalankan saat start
npm test -w @arkela/tenant-service
```

## Struktur

```
src/
  index.js              # bootstrap (JANGAN diubah kecuali perlu)
  routes.js             # daftar modul rute
  modules/<modul>/
    <modul>.routes.js     # path + middleware (sudah lengkap, isi handler-nya)
    <modul>.controller.js # lapisan HTTP
    <modul>.service.js    # logika bisnis + transaksi + enqueueEvent
    <modul>.repository.js # SQL berparameter
    <modul>.schemas.js    # skema zod
  events/handlers.js    # handler event yang dilanggani
  jobs.js               # job terjadwal
migrations/             # 001_base.sql (teknis), 002_schema.sql (domain)
test/
```
