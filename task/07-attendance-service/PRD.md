# PRD — Attendance & Session Service

> **Status:** ⬜ Belum mulai · **Penanggung jawab:** _(isi nama & NIM)_ · **Kode:** `services/attendance-service` · **Port:** 3006 · **DB:** `attendance_db` · **ID tugas:** `ATT-xx`

## 1. Ringkasan

Mencatat pelaksanaan sesi: check-in dengan validasi geofence, akurasi GPS, heuristik GPS palsu, dan swafoto; check-out; evaluasi 45 detik (jurnal kelas + penilaian per siswa); serta peninjauan presensi anomali. Pengiriman evaluasi adalah pemicu utama siklus tertutup (event session.reported).

## 2. Referensi

- Dokumen Arsitektur Microservices Arkela (folder `docs/`), Bab 5 dan Bab 8.
- SRS Arkela v2.0: FR-TTR-07, FR-TTR-08, FR-TTR-09, FR-ADM-14, FR-ADM-15, FR-ORT-06, FR-SIS-03, NFR-06, NFR-24.

## 3. Ruang lingkup

**Termasuk:**

- Check-in: ambil data sesi dari Scheduling (sinkron), tolak on_hold (QUOTA_LOCKED) & bukan tentornya, hitung jarak PostGIS ST_Distance ke titik acuan, flag anomali.
- Swafoto diunggah ke MinIO (prefiks tenants/{tenant_id}/attendance/...), DB hanya menyimpan object key.
- Dukungan offline PWA: Idempotency-Key + device_time & server_time.
- Check-out (minimal 50% durasi kecuali dengan alasan), auto check-out 2 jam setelah jam selesai.
- Evaluasi: jurnal (mapel, bab, catatan, 1-3 foto) + per siswa (kehadiran, skor 1-5, nilai, catatan <= 300 karakter).
- Satu transaksi lokal + outbox session.reported (konsumen: Billing, Payroll, Scheduling, Notification).
- Monitor presensi hari ini & keputusan anomali (approve/reject) -> attendance.disputed / attendance.resolved.
- Riwayat laporan belajar untuk Portal Keluarga.

**Tidak termasuk (milik service lain):**

- Pemotongan kuota (Billing).
- Perhitungan honor (Payroll).
- Pengiriman WhatsApp laporan (Notification).

## 4. Dependensi

- Scheduling (/internal/sessions/:id)
- Tenant & Subscription (/internal/settings: radius, toleransi akurasi, batas telat)
- MinIO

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
| Event diterbitkan | 6 |
| Event dilanggani | 2 |
| Job terjadwal | 3 |
| Tabel domain | 5 |

## 7. Kriteria penerimaan

- [ ] Check-in jarak 150 m (radius 200 m) tercatat valid tanpa anomali.
- [ ] Check-in jarak 450 m tercatat dengan flag OUT_OF_RADIUS dan muncul di monitor.
- [ ] Tentor tidak dapat check-in pada sesi on_hold (QUOTA_LOCKED).
- [ ] Satu kali Kirim menghasilkan tepat satu mutasi kuota per siswa, satu item honor, satu pesan laporan per siswa.

## 8. Definition of Done (berlaku semua tugas)

1. Kriteria penerimaan tugas lulus di lingkungan lokal (docker compose).
2. Uji otomatis ditulis (unit + integrasi), termasuk uji isolasi tenant (data tenant lain tidak dapat diakses).
3. Validasi hak akses di backend (middleware rute sudah disiapkan; cek kepemilikan data di service).
4. Tidak ada SQL ke database service lain; data lintas service lewat klien internal atau event.
5. `npm run lint` dan `npm test` lulus; status di `05-tugas.md` diperbarui.
