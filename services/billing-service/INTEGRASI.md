# Integrasi billing — Fadly

Gunakan satu DATABASE_URL PostgreSQL khusus billing pada proses ini. Untuk Neon, gunakan koneksi langsung dengan TLS ke database terpisah dan peran tanpa BYPASSRLS. Jangan memasang satu DATABASE_URL global di monorepo. Migrasi dijalankan oleh bootstrap. Jangan menyimpan kredensial dalam Git.

Midtrans Snap memakai sandbox secara bawaan. Pasang MIDTRANS_SERVER_KEY di pengelola rahasia service. MIDTRANS_PRODUCTION=true hanya untuk produksi. Arahkan callback HTTPS ke /api/v1/webhooks/midtrans. Link /pay/:token membutuhkan domain tenant yang diresolusikan gateway. URL di event masih relatif. Untuk invoice manual tanpa kontrak, kirim branch_code saat issue. Untuk daftar invoice orang tua, kirim family_id yang akan diperiksa terhadap parent_user_id dari MDS-28.

Invoice otomatis memakai jatuh tempo tujuh hari. Konfirmasi kebijakan ini dengan tim. Konfirmasi juga nama properti quota_critical_threshold dan hard_lock dari TNT-19. Statistik kuota masih memakai ambang dua. H-1, H dan H+3 menggunakan days_overdue -1, 0 dan 3. Debit ulang setelah sengketa memakai adjustment karena indeks sesi unik. Belum mencakup PDF, penagihan bulanan, diskon saudara otomatis, atau uji sandbox dengan akun asli. Jangan aktifkan produksi sebelum pengujian tersebut.

Untuk menjalankan uji SQL tambahan di PowerShell, instal PGlite di luar repo dan tentukan lokasi modul sebelum verifikasi.

```powershell
npm.cmd install --prefix "$env:TEMP/arkela-test-db" @electric-sql/pglite --ignore-scripts
$env:ARKELA_PGLITE="$env:TEMP/arkela-test-db/node_modules/@electric-sql/pglite"
npm.cmd run verify
```

Tanpa ARKELA_PGLITE, test integrasi SQL opsional dilewati. Uji ini memakai transaksi lokal dan respons provider simulasi. Uji Docker dengan role aplikasi tetap diperlukan untuk mengecek RLS.
