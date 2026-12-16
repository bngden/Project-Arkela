# 05 — Daftar Tugas Identity & Access Service

Perbarui kolom **Status** saat mengerjakan: ⬜ Belum → 🟨 Dikerjakan (nama) → ✅ Selesai.
Satu tugas = satu branch `feat/identity-<ID>` dan satu Pull Request (lihat CONTRIBUTING.md).

## Urutan yang disarankan

1. Pahami `01-database.md` dan `04-aturan-bisnis.md`.
2. Kerjakan endpoint inti dan endpoint `/internal/*` lebih dulu (dibutuhkan service lain).
3. Kerjakan handler event (`03-events.md`).
4. Kerjakan job terjadwal dan tugas lainnya.
5. Tulis uji kriteria penerimaan di `PRD.md` bagian 7.

## Tabel tugas

| ID | Tugas | Jenis | Status |
|---|---|---|---|
| IDN-00 | Migrasi 001_base + 002_schema | Database | ✅ Fondasi |
| IDN-01 | POST `/api/v1/auth/login` — Login email + kata sandi | Endpoint (auth) | ✅ Fondasi |
| IDN-02 | POST `/api/v1/auth/otp/request` — Minta OTP WhatsApp (Tentor) | Endpoint (auth) | ✅ Selesai (Agis) |
| IDN-03 | POST `/api/v1/auth/otp/verify` — Tukar OTP dengan token | Endpoint (auth) | ✅ Selesai (Agis) |
| IDN-04 | POST `/api/v1/auth/magic-link/consume` — Tukar magic link dengan token | Endpoint (auth) | ✅ Selesai (Agis) |
| IDN-05 | POST `/api/v1/auth/refresh` — Rotasi refresh token | Endpoint (auth) | ✅ Fondasi |
| IDN-06 | POST `/api/v1/auth/logout` — Cabut refresh token perangkat | Endpoint (auth) | ✅ Fondasi |
| IDN-07 | POST `/api/v1/users/:id/magic-link` — Terbitkan magic link untuk Orang Tua/Siswa | Endpoint (auth) | ✅ Selesai (Agis) |
| IDN-08 | GET `/api/v1/me` — Profil login, peran, izin, cabang | Endpoint (users) | ✅ Fondasi |
| IDN-09 | GET `/api/v1/users` — Daftar staf tenant | Endpoint (users) | ✅ Selesai (Agis) |
| IDN-10 | POST `/api/v1/users` — Undang staf (Admin/Manajer) | Endpoint (users) | ✅ Selesai (Agis) |
| IDN-11 | PUT `/api/v1/users/:id/roles` — Ubah peran & izin staf | Endpoint (users) | ✅ Selesai (Agis) |
| IDN-12 | PUT `/api/v1/users/:id/branches` — Atur penugasan cabang staf | Endpoint (users) | ✅ Selesai (Agis) |
| IDN-13 | POST `/api/v1/users/:id/deactivate` — Nonaktifkan akun | Endpoint (users) | ✅ Selesai (Agis) |
| IDN-14 | POST `/internal/oauth/token` — Token layanan (client credentials) | Endpoint (internal) | ✅ Fondasi |
| IDN-15 | POST `/internal/users` — Buat akun Owner/Tentor/Orang Tua dari service lain | Endpoint (internal) | ✅ Selesai (Agis) |
| IDN-16 | GET `/.well-known/jwks.json` — Kunci publik JWT (JWKS) | Endpoint (internal) | ✅ Fondasi |
| IDN-17 | Handler `tenant.status_changed` | Event | ✅ Selesai (Agis) |
| IDN-18 | Handler `tutor.status_changed` | Event | ✅ Selesai (Agis) |
| IDN-19 | Job `purge-expired-tokens` (1 jam) | Job | ✅ Selesai (Agis) |
| IDN-20 | 2FA TOTP wajib untuk Super Admin — Tambah alur setup & verifikasi TOTP (kolom users.totp_secret_enc sudah ada). Login super_admin tanpa TOTP ditolak. | Lainnya | ✅ Selesai (Agis) |
| IDN-21 | Uji isolasi tenant & pencabutan token — Uji: token tenant A ditolak untuk data tenant B; setelah IDN-11 token lama ditolak gateway. | Lainnya | ✅ Selesai (Agis) |

## Langkah standar per tugas endpoint

1. Buka `src/modules/<modul>/<modul>.routes.js`, cari baris berkomentar ID tugas.
2. Tulis skema zod di `<modul>.schemas.js` → tambahkan `validate({ body/query/params })` sebelum handler.
3. Tulis SQL di `<modul>.repository.js` (fungsi menerima `client`).
4. Tulis logika di `<modul>.service.js` memakai `deps.db.withTenant(req.tenantId, ...)`, `assertTransition()`, `enqueueEvent()`.
5. Tulis handler di `<modul>.controller.js` dengan `asyncHandler()`; ganti `notImplemented('<ID>')` di routes.
6. Tambah uji di `test/`. Jalankan `npm test -w @arkela/identity-service`.
