# Aktivasi situs lembaga

1. Daftarkan host lembaga di Cloudflare Turnstile. Pasang site key publik sebagai `VITE_TURNSTILE_SITE_KEY` saat build web. Pasang `CAPTCHA_SECRET_KEY` dan `CAPTCHA_VERIFY_URL=https://challenges.cloudflare.com/turnstile/v0/siteverify` di contract-service. Jangan memasukkan secret ke variabel Vite.
2. Masuk sebagai Owner dan buka `/akun`. Isi email penerimaan lamaran atau WhatsApp berawalan 62. Tambah lowongan, testimoni yang disetujui, serta alamat cabang. Setiap entri langsung dipublikasikan. Hapus lowongan ketika ditutup. Semua data di `site.sections` dapat dibaca publik.
3. Periksa `/profil` sebagai pengunjung. Pilih program, selesaikan verifikasi dan kirim formulir. Pastikan prospek muncul satu kali di `/prospek`. Ketika verifikasi tidak aktif tombol kirim tetap terkunci.
4. Periksa `/karir`. Pelamar harus melengkapi dan mengirim draf di email atau WhatsApp. Email diutamakan. Situs tidak menyimpan CV atau status lamaran.

## Layanan eksternal

- Billing sandbox memakai `MIDTRANS_PRODUCTION=false`, `MIDTRANS_SERVER_KEY` dan `MIDTRANS_SIGNATURE_SECRET_KEY` untuk pemeriksaan webhook. Gunakan Server Key sandbox yang sama untuk kedua nilai. Uji transaksi dan penerimaan webhook sebelum aktivasi.
- OTP dan tautan masuk menggunakan WhatsApp. Pasang `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_GRAPH_VERSION`, `WHATSAPP_APP_SECRET` dan `WHATSAPP_VERIFY_TOKEN` pada notification-service. Periksa templat N-01 dan N-14 serta `MAGIC_LINK_BASE_URL` di identity-service. Token bot Telegram saja tidak mengalihkan dua alur ini.

Simpan rahasia di konfigurasi privat deployment. Jalankan `node --test web/scripts/public-site.test.mjs` dari root untuk uji logika situs tanpa panggilan eksternal.
