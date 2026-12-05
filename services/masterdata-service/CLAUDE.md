# Konteks kerja: User & Master Data Service

Baca dulu `/CLAUDE.md` di root repo. Aturan tambahan khusus folder ini:

1. Kamu sedang mengerjakan **User & Master Data Service** (`services/masterdata-service`, port 3003, database `masterdata_db`).
2. Sumber kebutuhan: `task/04-masterdata-service/` (PRD.md, 01-database.md, 02-api.md, 03-events.md, 04-aturan-bisnis.md, 05-tugas.md).
3. Kerjakan tugas berdasarkan ID di `05-tugas.md` (`MDS-xx`). Setelah selesai, ubah status ⬜ menjadi ✅ di tabel tersebut.
4. **Hanya ubah file di folder ini.** Jika butuh perubahan di `packages/`, `gateway/`, atau service lain, berhenti dan tulis usulan di `task/04-masterdata-service/CATATAN.md`.
5. Path endpoint dan middleware di `*.routes.js` sudah final; yang dikerjakan adalah handler (controller/service/repository/schemas).
6. Tabel sudah dibuat di `migrations/002_schema.sql`. Perubahan skema = berkas baru `003_*.sql`, bukan mengedit 002.
7. Data milik service lain diambil lewat `req.app.locals.internal` / `deps.internal` (klien internal) atau event — tidak pernah lewat database mereka.
8. Event hanya diterbitkan dengan `enqueueEvent(client, { producer: 'masterdata', type: EVENTS.X, ... })` di dalam transaksi.
