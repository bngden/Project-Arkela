# Usulan PR fondasi sebelum produksi

Status masih terbuka. Perlu satu persetujuan anggota lain sesuai CLAUDE.md bagian 6.

## Akses jaringan

Hapus publikasi port host 3001–3009 di docker-compose.yml. Pertahankan koneksi antarkontainer melalui nama service di jaringan privat. Publikasikan hanya gateway untuk trafik aplikasi. Batasi pula akses eksternal ke database, Redis, broker dan penyimpanan. Periksa hasil konfigurasi Compose dan uji dari luar host bahwa port service tertutup serta rute publik gateway berfungsi.

## GW-05

Gunakan koneksi Redis dari common untuk penghitung atomik bersama dengan TTL. Pisahkan prefiks batas umum (300 per menit per IP) dan login/OTP (20 per 10 menit per IP). Percayai header proxy hanya dari reverse proxy yang dikonfigurasi. Uji dua replika dengan Redis yang sama, respons 429, kedaluwarsa, dan kegagalan Redis.

## GW-06

Bangun spesifikasi gabungan dari sumber tiap service secara otomatis. Validasi operasi terhadap GATEWAY_ROUTES, keluarkan rute internal, beri namespace komponen dan perbarui referensi. Gagalkan build pada operasi duplikat, referensi putus, atau sumber yang hilang. Hubungkan /docs ke hasil tersebut dan pertahankan pembatasan akses dokumentasi.
