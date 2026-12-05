# Scheduling Service

Menyimpan pola jadwal, membangkitkan sesi sebanyak kuota tersisa, mendeteksi bentrok tentor/siswa/ruangan (termasuk jeda perjalanan), mengelola Bursa Order dan lamaran tentor, reschedule, pembatalan, substitusi 1-klik, serta menahan sesi (on_hold) saat hard-lock. Contoh persistence service pada dokumen arsitektur.

| Atribut | Nilai |
|---|---|
| Folder | `services/scheduling-service` |
| Paket npm | `@arkela/scheduling-service` |
| Port | `3005` |
| Database | `scheduling_db` (pengguna `scheduling_svc`) |
| Queue event | `scheduling.events` |
| PRD | [`task/06-scheduling-service/`](../../task/06-scheduling-service/PRD.md) |
| Prefiks ID tugas | `SCH-xx` |

## Menjalankan

```bash
# dari root repo, setelah `docker compose up -d postgres rabbitmq redis minio`
npm run dev -w @arkela/scheduling-service
npm run migrate -w @arkela/scheduling-service   # migrasi juga otomatis dijalankan saat start
npm test -w @arkela/scheduling-service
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
