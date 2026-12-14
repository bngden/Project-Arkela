# Integrasi payroll — Fadly

Gunakan DATABASE_URL PostgreSQL khusus payroll, terpisah dari billing dan notification. Di Neon gunakan koneksi langsung dengan TLS dan peran tanpa BYPASSRLS. Migrasi otomatis saat startup.

Job tutup buku mengharapkan payroll_closing_day berupa bilangan 1 sampai 31 dan timezone dari TNT-19. Konfirmasikan format dengan tim Tenant. Zona bawaan untuk tanggal tutup buku adalah Asia/Jakarta. Batas sesi di SQL mengikuti zona database. Endpoint tentor membutuhkan tutor_id dan memeriksa user_id dari MDS-25. Persetujuan mencatat event, pembuatan dan unduhan PDF slip belum tersedia. Uji PGlite mengikuti petunjuk di services/billing-service/INTEGRASI.md.
