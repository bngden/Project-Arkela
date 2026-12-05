# 02 — API Identity & Access Service

Semua endpoint **sudah didaftarkan** di `services/identity-service/src/modules/*/*.routes.js` dengan middleware akses yang benar
dan merespons `501 NOT_IMPLEMENTED` sampai dikerjakan. Tugasmu mengisi handler-nya, bukan membuat rute baru.

**Konvensi:** JSON `snake_case`; galat `{ "error": { "code", "message", "details", "request_id" } }` (kode di `@arkela/contracts` ERROR_CODES);
paginasi kursor `?cursor=&limit=` (default 20, maks 100); tenant SELALU dari token (`req.tenantId`), tidak pernah dari body.
Endpoint `/internal/*` hanya dapat dipanggil antarlayanan (token layanan) dan tidak diteruskan gateway.

## Ringkasan

| ID | Metode | Path | Akses | Idempotency-Key | Status |
|---|---|---|---|---|---|
| IDN-01 | POST | `/api/v1/auth/login` | Publik | - | ✅ Fondasi |
| IDN-02 | POST | `/api/v1/auth/otp/request` | Publik | - | ⬜ Belum |
| IDN-03 | POST | `/api/v1/auth/otp/verify` | Publik | - | ⬜ Belum |
| IDN-04 | POST | `/api/v1/auth/magic-link/consume` | Publik | - | ⬜ Belum |
| IDN-05 | POST | `/api/v1/auth/refresh` | Publik | - | ✅ Fondasi |
| IDN-06 | POST | `/api/v1/auth/logout` | Semua pengguna login | - | ✅ Fondasi |
| IDN-07 | POST | `/api/v1/users/:id/magic-link` | Owner, Admin/Manajer | - | ⬜ Belum |
| IDN-08 | GET | `/api/v1/me` | Semua pengguna login | - | ✅ Fondasi |
| IDN-09 | GET | `/api/v1/users` | Owner | - | ⬜ Belum |
| IDN-10 | POST | `/api/v1/users` | Owner | - | ⬜ Belum |
| IDN-11 | PUT | `/api/v1/users/:id/roles` | Owner | - | ⬜ Belum |
| IDN-12 | PUT | `/api/v1/users/:id/branches` | Owner | - | ⬜ Belum |
| IDN-13 | POST | `/api/v1/users/:id/deactivate` | Owner | - | ⬜ Belum |
| IDN-14 | POST | `/internal/oauth/token` | client_id + client_secret | - | ✅ Fondasi |
| IDN-15 | POST | `/internal/users` | Token layanan | - | ⬜ Belum |
| IDN-16 | GET | `/.well-known/jwks.json` | Publik | - | ✅ Fondasi |


## IDN-01 — Login email + kata sandi

`POST /api/v1/auth/login` · Modul `auth` · Akses: Publik

Tenant diambil dari header X-Tenant-Id (diisi gateway dari host). Tanpa tenant = login Konsol Platform (hanya super_admin). Gagal 5x -> akun terkunci 15 menit (ACCOUNT_LOCKED). Catat login_audits.

Contoh request:

```json
{ "email": "owner@demo.arkela.local", "password": "Owner#12345" }
```

Contoh respons:

```json
{ "access_token": "eyJ...", "token_type": "Bearer", "expires_in": 900, "refresh_token": "q3l...", "user": { "id": "...", "tenant_id": "...", "roles": ["owner"] } }
```

## IDN-02 — Minta OTP WhatsApp (Tentor)

`POST /api/v1/auth/otp/request` · Modul `auth` · Akses: Publik

Validasi nomor terdaftar sebagai user tenant berperan tutor. Batas 3 permintaan/10 menit/nomor. Simpan hash OTP (otp_codes), terbitkan event auth.otp_requested (berisi kode, hanya di jaringan internal). Selalu jawab 202 agar nomor tidak bisa ditebak.

## IDN-03 — Tukar OTP dengan token

`POST /api/v1/auth/otp/verify` · Modul `auth` · Akses: Publik

Maks. 5 percobaan per OTP. OTP sekali pakai. Sesi perangkat 30 hari (refresh token).

## IDN-04 — Tukar magic link dengan token

`POST /api/v1/auth/magic-link/consume` · Modul `auth` · Akses: Publik

Token sekali pakai, berlaku 24 jam, ditolak bila revoked_at terisi. Sesi portal 30 hari.

## IDN-05 — Rotasi refresh token

`POST /api/v1/auth/refresh` · Modul `auth` · Akses: Publik

Refresh token lama dicabut dan diganti (replaced_by). Pemakaian ulang token yang sudah dirotasi = indikasi pencurian: cabut seluruh family_id.

## IDN-06 — Cabut refresh token perangkat

`POST /api/v1/auth/logout` · Modul `auth` · Akses: Semua pengguna login

## IDN-07 — Terbitkan magic link untuk Orang Tua/Siswa

`POST /api/v1/users/:id/magic-link` · Modul `auth` · Akses: Owner, Admin/Manajer

Membuat magic_link_tokens dan event auth.magic_link_issued (Notification mengirim via WhatsApp).

## IDN-08 — Profil login, peran, izin, cabang

`GET /api/v1/me` · Modul `users` · Akses: Semua pengguna login

## IDN-09 — Daftar staf tenant

`GET /api/v1/users` · Modul `users` · Akses: Owner

## IDN-10 — Undang staf (Admin/Manajer)

`POST /api/v1/users` · Modul `users` · Akses: Owner

Buat user status invited + magic link aktivasi via email/WhatsApp. Cek batas paket tidak diperlukan untuk staf.

## IDN-11 — Ubah peran & izin staf

`PUT /api/v1/users/:id/roles` · Modul `users` · Akses: Owner

Naikkan users.token_version, tulis Redis tv:<user_id>, terbitkan user.roles_changed. Token lama langsung ditolak gateway (TOKEN_REVOKED).

## IDN-12 — Atur penugasan cabang staf

`PUT /api/v1/users/:id/branches` · Modul `users` · Akses: Owner

Ganti isi staff_branch_assignments; naikkan token_version agar klaim bids diperbarui.

## IDN-13 — Nonaktifkan akun

`POST /api/v1/users/:id/deactivate` · Modul `users` · Akses: Owner

Status deactivated, cabut semua refresh token, naikkan token_version, event user.deactivated.

## IDN-14 — Token layanan (client credentials)

`POST /internal/oauth/token` · Modul `internal` · Akses: client_id + client_secret

client_id = key service (lihat registry), client_secret dari env <KEY>_CLIENT_SECRET. Token typ=service berlaku 5 menit dengan scope internal:call reports:read tenants:resolve.

## IDN-15 — Buat akun Owner/Tentor/Orang Tua dari service lain

`POST /internal/users` · Modul `internal` · Akses: Token layanan

Dipanggil Tenant & Subscription (Owner), User & Master Data (tutor, parent). Idempoten berdasarkan (tenant_id, email/phone).

## IDN-16 — Kunci publik JWT (JWKS)

`GET /.well-known/jwks.json` · Modul `internal` · Akses: Publik
