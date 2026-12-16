# Integrasi notification — Fadly

## Telegram untuk tagihan, pengingat dan pelunasan

NTF-24 sampai NTF-26 menggunakan Telegram untuk keluarga yang dipasangkan. NTF-29 mengirim dari antrean setiap lima detik, maksimal tiga percobaan. Akun tanpa pasangan tetap mengikuti aturan WhatsApp yang sudah ada. Riwayat in-app tetap disimpan.

### Demo Windows

Untuk menguji pembayaran melalui Snap, jalankan dari root repo dengan kedua service aktif dan koneksi RabbitMQ siap.

```powershell
.\services\notification-service\demo-telegram.ps1 -Midtrans
```

Kirim kode baru ke bot di chat pribadi dan tekan Enter di terminal. Masukkan Server Key Sandbox saat diminta. Hanya proses Billing demo yang menerima kunci ini. Skrip tidak menyimpan Server Key ke disk. Di Telegram, pilih **Bayar Sekarang • Sandbox** lalu pilih BCA Virtual Account. Gunakan [simulator BCA Midtrans](https://simulator.sandbox.midtrans.com/bca/va/index) untuk pembayaran uji Rp50.000. Jangan gunakan aplikasi bank asli.

Biarkan terminal terbuka. Demo memeriksa status setiap 10 detik hingga 30 menit. Setelah pembayaran terverifikasi, Billing mencatat pembayaran dan kuitansi. Notification mengirim status LUNAS beserta ID kuitansi dalam bentuk teks. Menutup terminal menghentikan pemeriksaan demo. Menjalankan ulang membuat invoice baru. Mode ini memakai tenant uji terpisah dan tidak memerlukan webhook publik.

Jalankan Billing dan Notification versi terbaru dengan PostgreSQL Docker dan RabbitMQ aktif. Dari PowerShell di root repo jalankan `.\services\notification-service\demo-telegram.ps1`. Port PostgreSQL bawaan demo 55432 dapat diganti dengan `-PortDatabase 5432`. Token dimasukkan tersembunyi dan disimpan menggunakan DPAPI di akun Windows saat ini di luar Git, dalam `%LOCALAPPDATA%\Arkela\telegram.dpapi`. Gunakan `-GantiToken` untuk mengganti bot. Pilihan `-Offline` hanya memeriksa antrean tanpa token atau pengiriman. Gunakan bot khusus tanpa webhook atau konsumen getUpdates lain.

Skrip membuat tenant dan keluarga acak untuk data uji, menjalankan Gateway dan router Billing pada port loopback sementara, memakai kunci JWT sementara dan simulasi resolusi tenant, lalu memanggil API invoice dan pembayaran manual Rp50.000. Data uji tersimpan di database lokal. Proses Billing menerbitkan outbox ke RabbitMQ dan Notification memprosesnya. Demo tidak memerlukan Identity, Master Data atau Midtrans. Jangan gunakan database produksi.

### Pemasangan keluarga oleh operator

Siapkan TELEGRAM_BOT_TOKEN di proses Notification dan alat operator atau gunakan token Windows di atas untuk pengembangan. Pastikan Identity dan MDS-28 aktif. Jalankan `node services/notification-service/scripts/link-telegram.js TENANT_UUID FAMILY_UUID PARENT_USER_UUID` dengan konfigurasi database Notification yang sama. Berikan kode satu kali hanya kepada pemilik keluarga melalui kanal terverifikasi. Kode berlaku lima menit. Pasangan baru menggantikan pasangan sebelumnya. Sistem memeriksa parent_user_id dari Master Data ketika menerima event. Tidak ada pengalihan seluruh tagihan ke chat admin.

Tautan pembayaran disertakan hanya untuk TELEGRAM_PAYMENT_TENANT yang cocok dan TELEGRAM_PAYMENT_ORIGIN HTTPS milik tenant tersebut. Nama siswa tidak disertakan karena tidak ada dalam payload invoice. Status sent berarti Telegram menerima permintaan. Jika respons jaringan hilang, pengulangan bisa menghasilkan duplikat.

Gunakan DATABASE_URL PostgreSQL khusus notification, terpisah dari kedua service keuangan. Di Neon gunakan koneksi langsung dengan TLS dan role tanpa BYPASSRLS.

Konfigurasi WhatsApp melalui pengelola rahasia dengan WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, WHATSAPP_GRAPH_VERSION, WHATSAPP_VERIFY_TOKEN dan WHATSAPP_APP_SECRET. Pasang webhook HTTPS /api/v1/webhooks/whatsapp. Pastikan gateway meneruskan body asli serta X-Hub-Signature-256. Gunakan template Meta yang telah disetujui di message_templates untuk N-02, N-03, N-04, N-06, N-07 dan N-08. Urutan parameter mengikuti src/events/family.js. Tanpa template aktif dan provider_template_name, pesan tetap mengantre. Tautan pembayaran masih relatif dan perlu domain tenant sebelum digunakan di WhatsApp.

Koordinasikan CRM-12 agar mengembalikan family_id dan MDS-28 agar mengembalikan parent_user_id, whatsapp_number atau phone serta whatsapp_opt_in boolean. Pengiriman WA membutuhkan persetujuan eksplisit. Laporan operasional membutuhkan period dalam format YYYY-MM dan branch_id bagi admin. Sumber yang tidak tersedia masuk incomplete_sources. Pengiriman nyata, pengukuran waktu pengiriman, kuota WA, email cadangan, broadcast, helpdesk, ekspor dan notifikasi lain belum siap. Uji PGlite mengikuti petunjuk di services/billing-service/INTEGRASI.md.
