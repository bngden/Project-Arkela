# PRD — Billing & Payment Service

> **Status:** ⬜ Belum mulai · **Penanggung jawab:** _(isi nama & NIM)_ · **Kode:** `services/billing-service` · **Port:** 3007 · **DB:** `billing_db` · **ID tugas:** `BIL-xx`

## 1. Ringkasan

Menerbitkan invoice kepada orang tua (pendaftaran, kuota kritis, awal bulan), mencatat pembayaran manual & Midtrans, menerbitkan kuitansi, dan memegang buku besar kuota (quota_ledgers) beserta hard-lock.

## 2. Referensi

- Dokumen Arsitektur Microservices Arkela (folder `docs/`), Bab 5 dan Bab 8.
- SRS Arkela v2.0: FR-ADM-16, FR-ADM-17, FR-ADM-18, FR-ORT-04, FR-ORT-07, SRS Tabel 7.4, Bab 9.3 quota_ledgers, SRS Tabel 10.1 Midtrans.

## 3. Ruang lingkup

**Termasuk:**

- Salinan ringkas kontrak (billing_contracts) dari event untuk harga, kuota, siswa, kode cabang.
- Invoice otomatis: pemicu 1 pendaftaran (contract.created), 2 kuota kritis, 3 awal bulan (skema bulanan); item manual & diskon kakak-adik.
- Nomor INV/{KODE_CABANG}/{YYYY}/{MM}/{urut 5 digit} tanpa celah per cabang per bulan.
- Pembayaran manual (verifikasi Staf Keuangan) dan Midtrans Snap + webhook bertanda tangan SHA512 (Fase 2).
- Kuitansi KW/{KODE_CABANG}/{YYYY}/{MM}/{urut}.
- Buku besar kuota: kredit saat lunas, debit per siswa Hadir/Alpa saat session.reported, kompensasi saat disputed.
- Hard-lock: kuota 0 + invoice perpanjangan belum lunas -> quota.exhausted. Mode 'peringatan saja' boleh negatif sampai -2.

**Tidak termasuk (milik service lain):**

- Penahanan sesi (Scheduling mengonsumsi quota.exhausted).
- Pengiriman pesan (Notification).

## 4. Dependensi

- Midtrans (Snap API + notifikasi HTTP)
- Tenant & Subscription (/internal/settings: ambang kuota kritis, mode hard-lock)
- User & Master Data (diskon kakak-adik: jumlah anak aktif)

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
| Endpoint (publik + internal) | 15 |
| Event diterbitkan | 6 |
| Event dilanggani | 6 |
| Job terjadwal | 3 |
| Tabel domain | 10 |

## 7. Kriteria penerimaan

- [ ] Saldo kuota selalu sama dengan jumlah delta pada buku besar.
- [ ] Webhook Midtrans yang sama diterima dua kali tidak membuat pembayaran ganda.
- [ ] Invoice yang di-void tetap tercatat dengan nomor aslinya dan tidak terhitung di laporan pendapatan.
- [ ] Kuota mencapai 2 -> invoice perpanjangan terbit & event quota.critical; kuota 0 belum lunas -> quota.exhausted.

## 8. Definition of Done (berlaku semua tugas)

1. Kriteria penerimaan tugas lulus di lingkungan lokal (docker compose).
2. Uji otomatis ditulis (unit + integrasi), termasuk uji isolasi tenant (data tenant lain tidak dapat diakses).
3. Validasi hak akses di backend (middleware rute sudah disiapkan; cek kepemilikan data di service).
4. Tidak ada SQL ke database service lain; data lintas service lewat klien internal atau event.
5. `npm run lint` dan `npm test` lulus; status di `05-tugas.md` diperbarui.
