# Payroll Service

Menghitung hak tentor per periode dari sesi berstatus reported: honor mengajar (net fee snapshot kontrak), uang transport Home Visit, bonus, dan potongan; draf ditinjau Staf Keuangan, disetujui Owner, lalu slip PDF terbit. Nilai tarif tidak pernah di-hardcode.

| Atribut | Nilai |
|---|---|
| Folder | `services/payroll-service` |
| Paket npm | `@arkela/payroll-service` |
| Port | `3008` |
| Database | `payroll_db` (pengguna `payroll_svc`) |
| Queue event | `payroll.events` |
| PRD | [`task/09-payroll-service/`](../../task/09-payroll-service/PRD.md) |
| Prefiks ID tugas | `PAY-xx` |

## Menjalankan

```bash
# dari root repo, setelah `docker compose up -d postgres rabbitmq redis minio`
npm run dev -w @arkela/payroll-service
npm run migrate -w @arkela/payroll-service   # migrasi juga otomatis dijalankan saat start
npm test -w @arkela/payroll-service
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
