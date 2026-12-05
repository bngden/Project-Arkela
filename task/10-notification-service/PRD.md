# PRD — Notification & Reporting Service

> **Status:** ⬜ Belum mulai · **Penanggung jawab:** _(isi nama & NIM)_ · **Kode:** `services/notification-service` · **Port:** 3009 · **DB:** `notification_db` · **ID tugas:** `NTF-xx`

## 1. Ringkasan

Mengirim notifikasi katalog SRS Bab 10.2 (N-01 s.d. N-16) via WhatsApp Business Cloud API (BSP), email, Web Push, dan in-app; broadcast terarah; helpdesk; serta menyusun laporan operasional dengan pola aggregation (API composition) tanpa mengakses database layanan lain.

## 2. Referensi

- Dokumen Arsitektur Microservices Arkela (folder `docs/`), Bab 5 dan Bab 8.
- SRS Arkela v2.0: Bab 10.1-10.2, FR-ADM-20, FR-ADM-21, FR-ADM-23, FR-OWN-02, FR-ORT-02, FR-ORT-03, NFR-04.

## 3. Ruang lingkup

**Termasuk:**

- Template pesan (kode N-xx, kategori utility/authentication/marketing, nama template Meta).
- Konsumsi event -> outbound_messages (idempoten per event_id + penerima + kode) -> kirim ke BSP dengan retry 3x, cadangan email.
- Webhook WhatsApp: verifikasi hub.challenge, validasi X-Hub-Signature-256, perbarui status pesan.
- Notifikasi in-app per pengguna + tandai dibaca.
- Broadcast template ke segmen (cabang, jenjang, kelas, status kontrak, tentor per mapel); opt-out dikecualikan; kuota WA tenant.
- Tiket helpdesk (kategori, status, SLA 4 jam kerja).
- Laporan operasional agregat (5 layanan sumber, paralel, timeout 3 detik, penanda incomplete_sources), snapshot, ekspor XLSX/PDF, ringkasan WA bulanan.

**Tidak termasuk (milik service lain):**

- Data transaksi sumber (tetap milik layanan asal).
- Inbox chat terpadu (Fase 2).

## 4. Dependensi

- WhatsApp Business Cloud API via BSP
- Layanan email transaksional
- User & Master Data (/internal/families/:id/contacts, /internal/tutors/:id)
- Semua layanan /internal/stats/*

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
| Event diterbitkan | 2 |
| Event dilanggani | 15 |
| Job terjadwal | 3 |
| Tabel domain | 12 |

## 7. Kriteria penerimaan

- [ ] Laporan WhatsApp terkirim < 2 menit (p95) setelah evaluasi.
- [ ] Event session.reported yang sama dua kali hanya menghasilkan satu pesan per siswa.
- [ ] Webhook dengan X-Hub-Signature-256 salah ditolak 401 INVALID_SIGNATURE.
- [ ] Laporan agregat tetap dikembalikan bila satu layanan sumber mati, dengan incomplete_sources berisi layanan tersebut.

## 8. Definition of Done (berlaku semua tugas)

1. Kriteria penerimaan tugas lulus di lingkungan lokal (docker compose).
2. Uji otomatis ditulis (unit + integrasi), termasuk uji isolasi tenant (data tenant lain tidak dapat diakses).
3. Validasi hak akses di backend (middleware rute sudah disiapkan; cek kepemilikan data di service).
4. Tidak ada SQL ke database service lain; data lintas service lewat klien internal atau event.
5. `npm run lint` dan `npm test` lulus; status di `05-tugas.md` diperbarui.
