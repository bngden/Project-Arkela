-- IDN-20: 2FA TOTP Super Admin. totp_secret_enc (002) menyimpan rahasia terenkripsi;
-- totp_enabled_at terisi setelah kode pertama terverifikasi; totp_last_step mencegah kode dipakai ulang.
ALTER TABLE users ADD COLUMN totp_enabled_at timestamptz;
ALTER TABLE users ADD COLUMN totp_last_step bigint;
