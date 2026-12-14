# Integrasi notification — Fadly

Gunakan DATABASE_URL PostgreSQL khusus notification, terpisah dari kedua service keuangan. Di Neon gunakan koneksi langsung dengan TLS dan role tanpa BYPASSRLS.

Konfigurasi WhatsApp melalui pengelola rahasia dengan WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, WHATSAPP_GRAPH_VERSION, WHATSAPP_VERIFY_TOKEN dan WHATSAPP_APP_SECRET. Pasang webhook HTTPS /api/v1/webhooks/whatsapp. Pastikan gateway meneruskan body asli serta X-Hub-Signature-256. Gunakan template Meta yang telah disetujui di message_templates untuk N-02, N-03, N-04, N-06, N-07 dan N-08. Urutan parameter mengikuti src/events/family.js. Tanpa template aktif dan provider_template_name, pesan tetap mengantre. Tautan pembayaran masih relatif dan perlu domain tenant sebelum digunakan di WhatsApp.

Koordinasikan CRM-12 agar mengembalikan family_id dan MDS-28 agar mengembalikan parent_user_id, whatsapp_number atau phone serta whatsapp_opt_in boolean. Pengiriman WA membutuhkan persetujuan eksplisit. Laporan operasional membutuhkan period dalam format YYYY-MM dan branch_id bagi admin. Sumber yang tidak tersedia masuk incomplete_sources. Pengiriman nyata, pengukuran waktu pengiriman, kuota WA, email cadangan, broadcast, helpdesk, ekspor dan notifikasi lain belum siap. Uji PGlite mengikuti petunjuk di services/billing-service/INTEGRASI.md.
