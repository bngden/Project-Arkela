# User & Master Data Service

Sumber tunggal data master: profil tentor (status, tingkatan, kompetensi, ketersediaan, area layanan), keluarga dan alamat bergeokode, siswa dan profil pedagogis, master akademik (jenjang, mapel, bab), paket belajar dan tarif, kalender libur, serta impor data massal Excel.

| Atribut | Nilai |
|---|---|
| Folder | `services/masterdata-service` |
| Paket npm | `@arkela/masterdata-service` |
| Port | `3003` |
| Database | `masterdata_db` (pengguna `masterdata_svc`) |
| Queue event | `masterdata.events` |
| PRD | [`task/04-masterdata-service/`](../../task/04-masterdata-service/PRD.md) |
| Prefiks ID tugas | `MDS-xx` |

## Menjalankan

```bash
# dari root repo, setelah `docker compose up -d postgres rabbitmq redis minio`
npm run dev -w @arkela/masterdata-service
npm run migrate -w @arkela/masterdata-service   # migrasi juga otomatis dijalankan saat start
npm test -w @arkela/masterdata-service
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
