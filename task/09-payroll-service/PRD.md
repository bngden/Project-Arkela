# PRD — Payroll Service

> **Status:** ⬜ Belum mulai · **Penanggung jawab:** _(isi nama & NIM)_ · **Kode:** `services/payroll-service` · **Port:** 3008 · **DB:** `payroll_db` · **ID tugas:** `PAY-xx`

## 1. Ringkasan

Menghitung hak tentor per periode dari sesi berstatus reported: honor mengajar (net fee snapshot kontrak), uang transport Home Visit, bonus, dan potongan; draf ditinjau Staf Keuangan, disetujui Owner, lalu slip PDF terbit. Nilai tarif tidak pernah di-hardcode.

## 2. Referensi

- Dokumen Arsitektur Microservices Arkela (folder `docs/`), Bab 5 dan Bab 8.
- SRS Arkela v2.0: FR-ADM-19, FR-TTR-10, FR-OWN-08 (Fase 2), SRS Tabel 7.4 Payroll.

## 3. Ruang lingkup

**Termasuk:**

- Snapshot net fee & transport per kontrak (fee_snapshots) dari event contract.created/updated, berlaku mulai effective_from.
- payroll_items per sesi reported (unik per session_id) untuk tentor pelaksana (mendukung substitusi).
- Tahan/lepas item saat attendance.disputed/resolved.
- Tutup buku per tanggal kebijakan tenant -> payroll_periods + payrolls per tentor.
- Penyesuaian bonus/potongan dengan alasan; persetujuan Owner; status transferred.
- Slip PDF (periode, daftar sesi, total, rekening tersamar) di MinIO, akses signed URL 15 menit.
- Estimasi honor berjalan untuk PWA tentor.

**Tidak termasuk (milik service lain):**

- Transfer bank otomatis (Fase 2: ekspor file transfer massal).
- Kompensasi pembatalan H-0 (Fase 2).

## 4. Dependensi

- User & Master Data (/internal/tutors/:id untuk nama & rekening tersamar)
- Tenant & Subscription (/internal/settings: tanggal tutup buku)

## 5. Isi folder PRD ini

| Berkas | Isi |
|---|---|
| [01-database.md](01-database.md) | Tabel, kolom, PK/FK, RLS (migrasi sudah tersedia) |
| [02-api.md](02-api.md) | Endpoint publik & internal, akses, aturan, contoh |
| [03-events.md](03-events.md) | Event yang diterbitkan & dilanggani + payload |
| [04-aturan-bisnis.md](04-aturan-bisnis.md) | Aturan bisnis, mesin status, job terjadwal |
| [05-tugas.md](05-tugas.md) | Daftar tugas berurutan + status (diperbarui saat dikerjakan) |

## 6. Ringkasan angka

| Item | Jumlah |
|---|---|
| Endpoint (publik + internal) | 10 |
| Event diterbitkan | 2 |
| Event dilanggani | 5 |
| Job terjadwal | 1 |
| Tabel domain | 5 |

## 7. Kriteria penerimaan

- [ ] Honor sesi yang disubstitusi muncul di payroll tentor pengganti, bukan tentor utama.
- [ ] Event session.reported yang sama dua kali tidak membuat item ganda.
- [ ] Total payroll tentor sama dengan jumlah net fee sesi reported + transport + penyesuaian pada periode uji.

## 8. Definition of Done (berlaku semua tugas)

1. Kriteria penerimaan tugas lulus di lingkungan lokal (docker compose).
2. Uji otomatis ditulis (unit + integrasi), termasuk uji isolasi tenant (data tenant lain tidak dapat diakses).
3. Validasi hak akses di backend (middleware rute sudah disiapkan; cek kepemilikan data di service).
4. Tidak ada SQL ke database service lain; data lintas service lewat klien internal atau event.
5. `npm run lint` dan `npm test` lulus; status di `05-tugas.md` diperbarui.
