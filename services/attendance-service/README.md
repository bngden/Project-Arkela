# Attendance & Session Service

Mencatat pelaksanaan sesi: check-in dengan validasi geofence, akurasi GPS, heuristik GPS palsu, dan swafoto; check-out; evaluasi 45 detik (jurnal kelas + penilaian per siswa); serta peninjauan presensi anomali. Pengiriman evaluasi adalah pemicu utama siklus tertutup (event session.reported).

| Atribut | Nilai |
|---|---|
| Folder | `services/attendance-service` |
| Paket npm | `@arkela/attendance-service` |
| Port | `3006` |
| Database | `attendance_db` (pengguna `attendance_svc`) |
| Queue event | `attendance.events` |
| PRD | [`task/07-attendance-service/`](../../task/07-attendance-service/PRD.md) |
| Prefiks ID tugas | `ATT-xx` |

## Menjalankan

```bash
# dari root repo, setelah `docker compose up -d postgres rabbitmq redis minio`
npm run dev -w @arkela/attendance-service
npm run migrate -w @arkela/attendance-service   # migrasi juga otomatis dijalankan saat start
npm test -w @arkela/attendance-service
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
