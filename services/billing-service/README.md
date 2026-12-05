# Billing & Payment Service

Menerbitkan invoice kepada orang tua (pendaftaran, kuota kritis, awal bulan), mencatat pembayaran manual & Midtrans, menerbitkan kuitansi, dan memegang buku besar kuota (quota_ledgers) beserta hard-lock.

| Atribut | Nilai |
|---|---|
| Folder | `services/billing-service` |
| Paket npm | `@arkela/billing-service` |
| Port | `3007` |
| Database | `billing_db` (pengguna `billing_svc`) |
| Queue event | `billing.events` |
| PRD | [`task/08-billing-service/`](../../task/08-billing-service/PRD.md) |
| Prefiks ID tugas | `BIL-xx` |

## Menjalankan

```bash
# dari root repo, setelah `docker compose up -d postgres rabbitmq redis minio`
npm run dev -w @arkela/billing-service
npm run migrate -w @arkela/billing-service   # migrasi juga otomatis dijalankan saat start
npm test -w @arkela/billing-service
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
