# Notification & Reporting Service

Mengirim notifikasi katalog SRS Bab 10.2 (N-01 s.d. N-16) via WhatsApp Business Cloud API (BSP), email, Web Push, dan in-app; broadcast terarah; helpdesk; serta menyusun laporan operasional dengan pola aggregation (API composition) tanpa mengakses database layanan lain.

| Atribut | Nilai |
|---|---|
| Folder | `services/notification-service` |
| Paket npm | `@arkela/notification-service` |
| Port | `3009` |
| Database | `notification_db` (pengguna `notification_svc`) |
| Queue event | `notification.events` |
| PRD | [`task/10-notification-service/`](../../task/10-notification-service/PRD.md) |
| Prefiks ID tugas | `NTF-xx` |

## Menjalankan

```bash
# dari root repo, setelah `docker compose up -d postgres rabbitmq redis minio`
npm run dev -w @arkela/notification-service
npm run migrate -w @arkela/notification-service   # migrasi juga otomatis dijalankan saat start
npm test -w @arkela/notification-service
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
