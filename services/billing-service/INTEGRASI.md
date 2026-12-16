# Integrasi billing — Fadly

### BIL-26 dan dokumen privat

Ikuti [panduan demo PDF](../notification-service/INTEGRASI.md) untuk menyalakan Gotenberg dan MinIO. Konfigurasi Docker tambahan memakai image Bitnami Legacy MinIO untuk pengembangan lokal, volume arkela_pdf dan port loopback 9000, 9001 dan 3900. Jangan gunakan image legacy atau kredensial pengembangan pada produksi. Untuk deployment sediakan bucket privat dan set GOTENBERG_URL, S3_ENDPOINT, S3_BUCKET, S3_REGION, S3_ACCESS_KEY, S3_SECRET_KEY di service terkait. Endpoint penyimpanan harus dapat diakses oleh penerima URL. Gunakan kredensial berbeda per service dan batasi akses per prefix.

Job mencetak PDF setelah transaksi tersimpan. GET /api/v1/invoices/:id memberikan pdf_url dan payments[].receipt_url setelah file tersedia. Tautan berlaku 900 detik. Dokumen lama dengan pdf_key kosong ikut diproses. Jika render gagal, job akan mengulang. Periksa log dan kesehatan container saat lampiran belum muncul.

Untuk uji gabungan Telegram dan Midtrans gunakan `.\services\notification-service\demo-telegram.ps1 -Midtrans`. Instruksi lengkap ada di [panduan Notification](../notification-service/INTEGRASI.md). Demo menggunakan Snap Sandbox saat penerbitan invoice untuk tenant uji saja. Status awal 404 bisa muncul ketika pengguna belum memilih metode pembayaran. Tagihan tetap terbuka sampai pemeriksaan status berhasil. Kunci untuk webhook terpisah dari Server Key yang dipakai skrip.

Jalankan `.\services\billing-service\test-midtrans.ps1` dari root repo untuk mencoba Snap Sandbox Rp50.000. Server Key hanya dipakai selama perintah berjalan. Tes ini tidak mengubah invoice Arkela. Untuk webhook, konfigurasikan MIDTRANS_SIGNATURE_SECRET_KEY secara terpisah dengan Signature Secret Key dari lingkungan Midtrans yang sama. Lihat [Access Keys Midtrans](https://docs.midtrans.com/docs/access-keys).

Gunakan satu DATABASE_URL PostgreSQL khusus billing pada proses ini. Untuk Neon, gunakan koneksi langsung dengan TLS ke database terpisah dan peran tanpa BYPASSRLS. Jangan memasang satu DATABASE_URL global di monorepo. Migrasi dijalankan oleh bootstrap. Jangan menyimpan kredensial dalam Git.

Midtrans Snap memakai sandbox secara bawaan. Pasang MIDTRANS_SERVER_KEY di pengelola rahasia service. MIDTRANS_PRODUCTION=true hanya untuk produksi. Arahkan callback HTTPS ke /api/v1/webhooks/midtrans. Link /pay/:token membutuhkan domain tenant yang diresolusikan gateway. URL di event masih relatif. Untuk invoice manual tanpa kontrak, kirim branch_code saat issue. Untuk daftar invoice orang tua, kirim family_id yang akan diperiksa terhadap parent_user_id dari MDS-28.

Invoice otomatis memakai jatuh tempo tujuh hari. Konfirmasi kebijakan ini dengan tim. Konfirmasi juga nama properti quota_critical_threshold dan hard_lock dari TNT-19. Statistik kuota masih memakai ambang dua. H-1, H dan H+3 menggunakan days_overdue -1, 0 dan 3. Debit ulang setelah sengketa memakai adjustment karena indeks sesi unik. Penagihan bulanan dan diskon saudara otomatis belum tersedia. Uji ulang integrasi sebelum produksi.

Untuk menjalankan uji SQL tambahan di PowerShell, instal PGlite di luar repo dan tentukan lokasi modul sebelum verifikasi.

```powershell
npm.cmd install --prefix "$env:TEMP/arkela-test-db" @electric-sql/pglite --ignore-scripts
$env:ARKELA_PGLITE="$env:TEMP/arkela-test-db/node_modules/@electric-sql/pglite"
npm.cmd run verify
```

Tanpa ARKELA_PGLITE, test integrasi SQL opsional dilewati. Uji ini memakai transaksi lokal dan respons provider simulasi. Uji Docker dengan role aplikasi tetap diperlukan untuk mengecek RLS.
