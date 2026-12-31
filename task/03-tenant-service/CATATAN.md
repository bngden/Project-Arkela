# Catatan Tenant & Subscription Service

Usulan perubahan fondasi dan asumsi yang perlu dikonfirmasi. Tidak ada berkas fondasi yang diubah.

## Usulan perubahan fondasi (perlu PR berlabel `fondasi`)

1. **Event pengingat penagihan langganan (TNT-21).** Aturan bisnis meminta pengingat H-7/H-3/H-0/H+3/H+6 dan
   notifikasi Owner pada 80% batas paket. Katalog event tidak punya event untuk itu (tenant hanya menerbitkan
   `tenant.created`, `tenant.status_changed`, `branch.updated`, `settings.updated`), jadi job `subscription-billing`
   hanya menerbitkan invoice, mengubah status, dan mencatat audit. Usul: tambah event
   `subscription.reminder` (`tenant_id`, `invoice_number`, `due_date`, `days_offset`) dan
   `plan.usage_warning` (`tenant_id`, `limit`, `percent`), pelanggan: notification.
2. **Enkripsi kolom `_enc` bersama.** Belum ada helper AES-256-GCM di `packages/common`. Dipakai identity
   (`totp_secret_enc`) dan masterdata (`nik_enc`, `bank_account_enc`, `medical_notes_enc`).
   Usul: `encryptField()/decryptField()` di common dengan kunci dari env.

## Asumsi yang perlu dikonfirmasi tim bisnis

- **Kebijakan operasional (TNT-11):** SRS FR-OWN-07 tidak ada di repo. Hanya radius geofence (50-1.000 m) yang
  tertulis di PRD. Kunci dan rentang yang dipakai (`settings.schemas.js`): `geofence_radius_m` 50-1000 (default 100),
  `quota_critical_threshold` 1-10 (default 2), `evaluation_deadline_hours` 1-168 (default 24),
  `books_close_day` 1-28 (default 25). Kunci lain ditolak 422.
- **Kode Cabang Utama (TNT-01):** cabang otomatis memakai kode `UTAMA`; Owner dapat mengubah nama/alamat lewat TNT-08.
- **Domain subdomain:** `<slug>.${TENANT_BASE_DOMAIN}` (env, default `arkela.id`) dicatat di `tenant_domains` (verified).
- **Pemakaian tentor/siswa (TNT-20):** hanya pemakaian cabang yang dihitung di sini; jumlah tentor/siswa aktif
  dihitung Master Data (database mereka) lalu dibandingkan dengan `limits` yang dikembalikan endpoint ini.
- **TNT-22:** nilai seed paket (harga Starter/Bisnis `NULL`) menunggu konfirmasi tim bisnis. Tenant dengan
  `price_snapshot NULL` dilewati job invoice sampai harga ditentukan.

## Ketergantungan terbuka

- Identity `POST /internal/users` (IDN-15) — sudah dikerjakan di identity-service; TNT-01 dan job TNT-15 memakainya.
- Notification & Reporting: pengiriman email/WhatsApp undangan Owner via event `tenant.created` (bukan tanggung jawab service ini).

## Endpoint daftar tambahan (30 Des 2026)

- `GET /api/v1/branches/:id/rooms` dan `GET /platform/api/v1/subscription-invoices` (belum ada di PRD).

## TNT-22

Nilai dari migrasi 002 masih contoh. Urutan kuota adalah cabang, tentor aktif, siswa aktif.

| Paket | Harga bulanan | Kuota | Modul |
|---|---|---|---|
| Starter | NULL | 1 / 20 / 100 | Tidak ada |
| Reguler | Rp299.000 | 3 / 100 / 500 | Pembayaran |
| Bisnis | NULL | NULL / NULL / NULL | Pembayaran, domain kustom, RBAC kustom, audit |

Tim bisnis perlu menetapkan harga, arti NULL dan hak akses sebelum perubahan melalui migrasi baru.

## Kontrak platform

Rute Super Admin saat ini mencakup tenant, perubahan status, paket dan invoice. Diperlukan persetujuan kontrak dan ID tugas untuk pengelolaan feature flag, domain/SSL, WhatsApp, master global, pengumuman, tiket, monitor, backup dan tim. Tentukan pemilik data per service, hak akses, audit serta operasi yang diizinkan sebelum menambah rute.

Lamaran publik saat ini diteruskan ke kontak lembaga. Penyimpanan dan pelacakan lamaran membutuhkan kontrak terpisah dari bursa untuk tentor yang sudah memiliki akun.
