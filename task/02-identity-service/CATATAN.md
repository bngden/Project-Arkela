# Catatan Identity & Access Service

## IDN-20 — 2FA TOTP Super Admin (selesai)

- Migrasi `003_totp.sql` menambah `users.totp_enabled_at` dan `users.totp_last_step` (anti pakai-ulang kode).
- Alur: login Super Admin tanpa TOTP aktif -> 403 dengan `details.totp_setup` (secret + otpauth_uri); login berikutnya membawa
  `totp_code` benar -> 2FA aktif dan token terbit. Setelah aktif, `totp_code` wajib (401 `totp_required` bila kosong/salah; salah dihitung sebagai percobaan gagal).
- Rahasia terenkripsi AES-256-GCM dengan `IDENTITY_DATA_KEY` (wajib di production; tanpa kunci hanya kunci dev). Usul fondasi: helper enkripsi bersama di `packages/common`.
- Risiko diketahui: setup pertama hanya dilindungi kata sandi (rahasia dikembalikan di respons galat). Untuk produksi, pertimbangkan
  provisioning rahasia lewat saluran terpisah.
