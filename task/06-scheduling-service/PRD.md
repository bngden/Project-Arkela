# PRD — Scheduling Service

> **Status:** ⬜ Belum mulai · **Penanggung jawab:** _(isi nama & NIM)_ · **Kode:** `services/scheduling-service` · **Port:** 3005 · **DB:** `scheduling_db` · **ID tugas:** `SCH-xx`

## 1. Ringkasan

Menyimpan pola jadwal, membangkitkan sesi sebanyak kuota tersisa, mendeteksi bentrok tentor/siswa/ruangan (termasuk jeda perjalanan), mengelola Bursa Order dan lamaran tentor, reschedule, pembatalan, substitusi 1-klik, serta menahan sesi (on_hold) saat hard-lock. Contoh persistence service pada dokumen arsitektur.

## 2. Referensi

- Dokumen Arsitektur Microservices Arkela (folder `docs/`), Bab 5 dan Bab 8.
- SRS Arkela v2.0: FR-ADM-10, FR-ADM-11, FR-ADM-13, FR-TTR-05, FR-TTR-06, FR-TTR-11, FR-ORT-08, SRS Tabel 7.3, Bab 9.3.

## 3. Ruang lingkup

**Termasuk:**

- Menyimpan salinan ringkas kontrak (contract_snapshots) dari event contract.created/updated untuk membangkitkan sesi tanpa panggilan sinkron.
- Bursa Order: tiket berkode urut per tenant (prefiks dari kebijakan, default C), filter kelayakan dari Master Data, lamaran, penetapan, kedaluwarsa.
- Konfirmasi jadwal tentatif dan pembangkitan sesi (prabayar = sebanyak kuota tersisa; bulanan = 4 minggu bergulir).
- Deteksi bentrok: exclusion constraint DB (ruangan & tentor) + cek aplikasi (siswa, jeda perjalanan, jam operasional cabang).
- Kalender sesi (hari/minggu/bulan) untuk Admin, Tentor, Orang Tua.
- Reschedule, pembatalan (batas 2 jam tanpa potong kuota), substitusi 1 sesi, ganti tentor permanen.
- Hard-lock: sesi scheduled -> on_hold saat quota.exhausted; kembali scheduled saat invoice.paid.
- Pembaruan status sesi dari event Attendance (ongoing, reported, disputed, no_show).

**Tidak termasuk (milik service lain):**

- Check-in/out dan evaluasi (Attendance & Session).
- Perhitungan kuota (Billing & Payment).
- Smart Mapping (Fase 2, FR-ADM-12).

## 4. Dependensi

- User & Master Data (/internal/tutors/eligible, /internal/tutors/:id)
- Tenant & Subscription (/internal/branches/:id, /internal/settings)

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
| Endpoint (publik + internal) | 21 |
| Event diterbitkan | 6 |
| Event dilanggani | 11 |
| Job terjadwal | 2 |
| Tabel domain | 9 |

## 7. Kriteria penerimaan

- [ ] Memindahkan sesi ke jam yang bentrok dengan sesi lain tentor yang sama ditolak dan menampilkan sesi penyebab.
- [ ] Konfirmasi jadwal tentatif mengubah kontrak menjadi active dan sesi muncul di kalender tentor dan orang tua.
- [ ] Setelah tentor ditetapkan, tiket hilang dari Bursa semua tentor < 10 detik.
- [ ] Substitusi satu sesi tidak mengubah tentor pada sesi lain dalam kontrak.

## 8. Definition of Done (berlaku semua tugas)

1. Kriteria penerimaan tugas lulus di lingkungan lokal (docker compose).
2. Uji otomatis ditulis (unit + integrasi), termasuk uji isolasi tenant (data tenant lain tidak dapat diakses).
3. Validasi hak akses di backend (middleware rute sudah disiapkan; cek kepemilikan data di service).
4. Tidak ada SQL ke database service lain; data lintas service lewat klien internal atau event.
5. `npm run lint` dan `npm test` lulus; status di `05-tugas.md` diperbarui.
