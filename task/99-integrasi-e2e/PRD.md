# PRD — Uji Integrasi Ujung-ke-Ujung (E2E)

> **Status:** ⬜ Belum mulai · **Penanggung jawab:** semua anggota · **ID tugas:** `E2E-xx`

Tujuan: membuktikan siklus operasional tertutup SRS Bab 7.1 berjalan melintasi 9 service.

## Skenario utama (happy path)

| Langkah | Aksi (lewat gateway :8080, header `X-Tenant-Slug: demo`) | Service | Bukti yang diperiksa |
|---|---|---|---|
| 1 | Login Owner & Admin | Identity | Token diterima |
| 2 | Formulir publik `POST /public/v1/leads` | CRM | Prospek `new` |
| 3 | Konversi prospek, buat kontrak Home Visit 8 sesi tanpa tentor | CRM → Master Data, Scheduling | Kontrak `open`; event `contract.created`; invoice awal terbit (Billing) |
| 4 | Bayar invoice awal (manual) | Billing | `invoice.paid`; kuota +8 |
| 5 | Publikasi Bursa, tentor melamar, Admin menetapkan | Scheduling | `job_order.filled`; kontrak `tentative` |
| 6 | Konfirmasi jadwal | Scheduling | 8 sesi `scheduled`; kontrak `active` |
| 7 | Tentor check-in 150 m dari rumah siswa | Attendance | Sesi `ongoing`; pesan N-02 antre |
| 8 | Check-out + evaluasi | Attendance | `session.reported` → kuota 7 (Billing), item honor (Payroll), pesan N-03 (Notification), sesi `reported` (Scheduling) |
| 9 | Ulangi sampai kuota 2 | semua | Invoice perpanjangan + N-06 |
| 10 | Kuota 0 tanpa bayar | Billing → Scheduling | Sesi berikut `on_hold`; check-in ditolak `QUOTA_LOCKED` |
| 11 | Bayar perpanjangan | Billing → Scheduling | Sesi kembali `scheduled` |
| 12 | Tutup buku & approve payroll | Payroll → Notification | Slip PDF; N-13 |

## Tugas

| ID | Tugas | Status |
|---|---|---|
| E2E-01 | Skrip `scripts/e2e/happy-path.js` yang menjalankan langkah 1-12 lewat gateway dan memeriksa bukti | ⬜ Belum |
| E2E-02 | Uji isolasi tenant lintas service (buat tenant kedua, pastikan semua endpoint menolak data tenant demo) | ⬜ Belum |
| E2E-03 | Uji ketahanan: matikan Notification saat langkah 8, nyalakan lagi, pastikan pesan tetap terkirim (outbox + antrean) | ⬜ Belum |
