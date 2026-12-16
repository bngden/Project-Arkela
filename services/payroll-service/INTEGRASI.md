# Integrasi payroll — Fadly

PAY-17 mencetak slip setelah approval melalui Gotenberg dan menyimpannya di MinIO. PAY-09 melayani GET /api/v1/tutor/payslips/:id dengan URL privat 900 detik setelah mencocokkan user_id melalui MDS-25. Saat file belum tersedia, respons 409. Untuk akun yang berbeda, respons 404. Slip memakai rekening tersamar dan referensi ID singkat siswa serta mapel dari event baru. Data lama tanpa referensi tetap dapat dicetak. Untuk demo dengan profil tentor contoh, ikuti [panduan PDF](../notification-service/INTEGRASI.md).

Gunakan DATABASE_URL PostgreSQL khusus payroll, terpisah dari billing dan notification. Di Neon gunakan koneksi langsung dengan TLS dan peran tanpa BYPASSRLS. Migrasi otomatis saat startup.

Job tutup buku mengharapkan payroll_closing_day berupa bilangan 1 sampai 31 dan timezone dari TNT-19. Konfirmasikan format dengan tim Tenant. Zona bawaan untuk tanggal tutup buku adalah Asia/Jakarta. Batas sesi di SQL mengikuti zona database. Daftar slip dan estimasi honor menggunakan tutor_id dan memeriksa user_id dari MDS-25. Uji PGlite mengikuti petunjuk di services/billing-service/INTEGRASI.md.
