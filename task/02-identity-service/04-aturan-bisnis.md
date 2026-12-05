# 04 — Aturan Bisnis Identity & Access Service

## Aturan

1. Kata sandi di-hash bcrypt cost 12 (NFR-09). Kebijakan: minimal 8 karakter alfanumerik.
2. Akun Admin terkunci 15 menit setelah 5 kali gagal (SRS Tabel 3.2).
3. Klaim JWT: iss, aud, sub, tid, roles, perms, bids, tv, jti, typ=user (lihat dokumen arsitektur Tabel 9.1).
4. Super Admin: tenant_id NULL; hanya boleh login dari host Konsol Platform (tanpa X-Tenant-Id).
5. Sesi: Super Admin 8 jam, Tentor & Portal Keluarga 30 hari [SRS]; Owner & Admin 7 hari [Asumsi].
6. Perubahan peran atau penonaktifan akun WAJIB mencabut seluruh token aktif seketika (SRS Bab 3.4).
7. Endpoint publik selalu dibatasi laju di gateway; OTP 3 permintaan/10 menit/nomor.

## Job terjadwal

| ID | Nama | Interval | Tugas |
|---|---|---|---|
| IDN-19 | `purge-expired-tokens` | 1 jam | Hapus otp_codes & magic_link_tokens kedaluwarsa > 7 hari, refresh_tokens kedaluwarsa > 30 hari. |
