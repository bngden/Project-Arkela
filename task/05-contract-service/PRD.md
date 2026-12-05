# PRD — CRM & Contract Service

> **Status:** ⬜ Belum mulai · **Penanggung jawab:** _(isi nama & NIM)_ · **Kode:** `services/contract-service` · **Port:** 3004 · **DB:** `contract_db` · **ID tugas:** `CRM-xx`

## 1. Ringkasan

Mengelola prospek (CRM), trial class, dan kontrak kelas hybrid sebagai sumber pembangkitan sesi, tagihan, dan honor. Kontrak menyimpan snapshot harga jual, net fee tentor, dan uang transport saat dibuat.

## 2. Referensi

- Dokumen Arsitektur Microservices Arkela (folder `docs/`), Bab 5 dan Bab 8.
- SRS Arkela v2.0: FR-ADM-07, FR-ADM-08, FR-ADM-09, FR-WEB-03, SRS Tabel 7.2 & 7.4.

## 3. Ruang lingkup

**Termasuk:**

- Prospek dari formulir web (publik) dan input Admin; cek duplikasi berdasarkan nomor WA.
- Kanban prospek new -> contacted -> trial -> negotiation -> converted/lost (alasan wajib bila lost).
- Trial class (kontrak 1 sesi) + evaluasi trial.
- Kontrak: keluarga, multi-siswa, multi-mapel, paket, mode (home_visit/branch/online), jadwal terkunci/tentatif, harga negosiasi dengan alasan.
- Kode kontrak {KODE_CABANG}-{YYMM}-{urut 4 digit}.
- Mesin status kontrak sesuai SRS Tabel 7.2; perubahan status dari event Scheduling dan Billing.

**Tidak termasuk (milik service lain):**

- Memilih tentor dari pelamar & membangkitkan sesi (Scheduling).
- Menerbitkan invoice (Billing & Payment).

## 4. Dependensi

- User & Master Data (/internal/families-with-students, /internal/packages/:id)
- Scheduling (/internal/conflict-check)
- Tenant & Subscription (/internal/branches/:id)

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
| Endpoint (publik + internal) | 13 |
| Event diterbitkan | 5 |
| Event dilanggani | 4 |
| Job terjadwal | 2 |
| Tabel domain | 8 |

## 7. Kriteria penerimaan

- [ ] Kontrak privat Home Visit 2x seminggu kuota 8 -> Scheduling menghasilkan tepat 8 sesi.
- [ ] Kontrak Di Cabang pada ruangan terpakai di jam sama ditolak SCHEDULE_CONFLICT dengan detail sesi bentrok.
- [ ] Laporan konversi menampilkan jumlah prospek, trial, konversi per sumber per bulan.

## 8. Definition of Done (berlaku semua tugas)

1. Kriteria penerimaan tugas lulus di lingkungan lokal (docker compose).
2. Uji otomatis ditulis (unit + integrasi), termasuk uji isolasi tenant (data tenant lain tidak dapat diakses).
3. Validasi hak akses di backend (middleware rute sudah disiapkan; cek kepemilikan data di service).
4. Tidak ada SQL ke database service lain; data lintas service lewat klien internal atau event.
5. `npm run lint` dan `npm test` lulus; status di `05-tugas.md` diperbarui.
