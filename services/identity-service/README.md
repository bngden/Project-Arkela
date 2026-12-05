# Identity & Access Service

Menangani autentikasi seluruh peran, penerbitan dan validasi JWT (RS256 + JWKS), peran dan izin (RBAC), penugasan cabang staf, serta token layanan internal (client credentials).

| Atribut | Nilai |
|---|---|
| Folder | `services/identity-service` |
| Paket npm | `@arkela/identity-service` |
| Port | `3001` |
| Database | `identity_db` (pengguna `identity_svc`) |
| Queue event | `identity.events` |
| PRD | [`task/02-identity-service/`](../../task/02-identity-service/PRD.md) |
| Prefiks ID tugas | `IDN-xx` |

## Menjalankan

```bash
# dari root repo, setelah `docker compose up -d postgres rabbitmq redis minio`
npm run dev -w @arkela/identity-service
npm run migrate -w @arkela/identity-service   # migrasi juga otomatis dijalankan saat start
npm test -w @arkela/identity-service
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
