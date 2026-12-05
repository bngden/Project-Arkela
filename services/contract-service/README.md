# CRM & Contract Service

Mengelola prospek (CRM), trial class, dan kontrak kelas hybrid sebagai sumber pembangkitan sesi, tagihan, dan honor. Kontrak menyimpan snapshot harga jual, net fee tentor, dan uang transport saat dibuat.

| Atribut | Nilai |
|---|---|
| Folder | `services/contract-service` |
| Paket npm | `@arkela/contract-service` |
| Port | `3004` |
| Database | `contract_db` (pengguna `contract_svc`) |
| Queue event | `contract.events` |
| PRD | [`task/05-contract-service/`](../../task/05-contract-service/PRD.md) |
| Prefiks ID tugas | `CRM-xx` |

## Menjalankan

```bash
# dari root repo, setelah `docker compose up -d postgres rabbitmq redis minio`
npm run dev -w @arkela/contract-service
npm run migrate -w @arkela/contract-service   # migrasi juga otomatis dijalankan saat start
npm test -w @arkela/contract-service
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
