# PRD — Identity & Access Service

> **Status:** ⬜ Belum mulai · **Penanggung jawab:** _(isi nama & NIM)_ · **Kode:** `services/identity-service` · **Port:** 3001 · **DB:** `identity_db` · **ID tugas:** `IDN-xx`

## 1. Ringkasan

Menangani autentikasi seluruh peran, penerbitan dan validasi JWT (RS256 + JWKS), peran dan izin (RBAC), penugasan cabang staf, serta token layanan internal (client credentials).

## 2. Referensi

- Dokumen Arsitektur Microservices Arkela (folder `docs/`), Bab 5 dan Bab 8.
- SRS Arkela v2.0: Bab 3.4 Autentikasi dan Sesi, Bab 3.5 Matriks RBAC, FR-TTR-01, FR-ORT-01, FR-SA-14, FR-OWN-05, FR-OWN-06 (Fase 2), NFR-09.

## 3. Ruang lingkup

**Termasuk:**

- Login email + kata sandi (Super Admin, Owner, Admin) dengan penguncian 15 menit setelah 5 kali gagal.
- Login Tentor dengan nomor WhatsApp + OTP 6 digit (berlaku 5 menit, maks. 3 permintaan per 10 menit).
- Magic link sekali pakai untuk Orang Tua/Siswa (berlaku 24 jam, dapat dicabut).
- Access token JWT RS256 15 menit + refresh token berotasi (hash di DB).
- JWKS publik di /.well-known/jwks.json untuk gateway dan service lain.
- Pencabutan token seketika saat peran berubah/akun nonaktif melalui token_version (Redis + event).
- Peran bawaan, izin tambahan (finance:manage, reports:view, rooms:manage), penugasan cabang staf.
- Token layanan (typ=service) untuk panggilan /internal antarservice.

**Tidak termasuk (milik service lain):**

- Profil bisnis tentor/keluarga/siswa (milik User & Master Data).
- Status tenant dan paket (milik Tenant & Subscription).
- Pengiriman WhatsApp/email OTP (Identity hanya menerbitkan event auth.otp_requested; pengiriman oleh Notification & Reporting).
- 2FA TOTP Super Admin dan peran kustom (dikerjakan sebagai tugas lanjutan, lihat 05-tugas.md).

## 4. Dependensi

- Redis (token_version)
- Notification & Reporting (mengirim OTP & magic link via event)
- Tenant & Subscription (memanggil POST /internal/users saat registrasi tenant)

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
| Endpoint (publik + internal) | 16 |
| Event diterbitkan | 4 |
| Event dilanggani | 2 |
| Job terjadwal | 1 |
| Tabel domain | 11 |

## 7. Kriteria penerimaan

- [ ] Login dengan kata sandi salah 5x mengunci akun 15 menit (ACCOUNT_LOCKED).
- [ ] OTP berlaku 5 menit; permintaan ke-4 dalam 10 menit ditolak RATE_LIMITED.
- [ ] Setelah peran staf diubah, request memakai token lama dijawab 401 TOKEN_REVOKED oleh gateway.
- [ ] JWKS memuat kid yang sama dengan header JWT yang diterbitkan.

## 8. Definition of Done (berlaku semua tugas)

1. Kriteria penerimaan tugas lulus di lingkungan lokal (docker compose).
2. Uji otomatis ditulis (unit + integrasi), termasuk uji isolasi tenant (data tenant lain tidak dapat diakses).
3. Validasi hak akses di backend (middleware rute sudah disiapkan; cek kepemilikan data di service).
4. Tidak ada SQL ke database service lain; data lintas service lewat klien internal atau event.
5. `npm run lint` dan `npm test` lulus; status di `05-tugas.md` diperbarui.
