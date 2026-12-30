# Catatan implementasi Attendance & Session Service

## ATT-01 sampai ATT-04

- Tenant Service `GET /internal/settings` (TNT-19) masih mengembalikan `NOT_IMPLEMENTED`. Check-in menggunakan default PRD saat endpoint tersebut memang belum diimplementasikan: radius geofence 200 m, toleransi akurasi 100 m, dan batas telat 10 menit. Kegagalan upstream selain `NOT_IMPLEMENTED` tetap diteruskan.
- `session.reported` dari Attendance divalidasi terhadap katalog `packages/contracts`: payload berisi session/contract/tutor/branch, mode, substitution, waktu mulai, durasi aktual, waktu laporan, dan evaluasi setiap siswa. Payload juga sesuai dengan kebutuhan Scheduling Service. Handler Scheduling menerima status `done` ke `reported`; bila sesi masih `ongoing`, handler Scheduling lebih dulu mencatat `done`, lalu `reported`. ATT-03 mensyaratkan check-out sehingga Attendance mengirim laporan dari status `done`.
- `tutor_id` pada sesi adalah ID profil Master Data, sedangkan token memuat `userId`. Verifikasi memakai pola Scheduling Service melalui `GET /internal/tutors/by-user/:userId`. Rute pemetaan ini belum tercantum dalam rute maupun tugas Master Data; sampai tersedia, alur hanya bisa langsung diverifikasi bila kedua ID kebetulan sama. Perlu menambahkan endpoint pemetaan profil tentor sebagai pekerjaan upstream.
- ATT-09 memakai pemetaan Master Data `GET /internal/families/by-parent-user/:userId` atau `GET /internal/students/by-user/:userId`, mengikuti pola yang dipakai Scheduling. Kedua rute pemetaan belum tercantum pada rute Master Data saat ini. Jika rute tidak tersedia atau profil anak tidak dapat dipastikan, endpoint menolak akses dan tidak mengembalikan laporan; Master Data perlu menyediakan relasi akun-ke-anak.

## ATT-11 sampai ATT-15 — event dan job

- ATT-11/12 memakai `processed_events` atomik dari consumer umum. Attendance hanya dapat mengubah sesi yang ada dan belum check-in jika transisi ke `cancelled` sah. Scheduling membatalkan sesi terjadwal, tetapi `session_runs` Attendance dibuat saat check-in dan mesin status tidak mengizinkan `ongoing -> cancelled`; dalam kondisi itu handler mencatat log lalu tidak mengubah sesi.
- ATT-13 dapat menutup sesi `ongoing` lokal yang tidak memiliki check-out setelah 2 jam dari waktu akhir jadwal, lalu menerbitkan `session.checked_out`. Deteksi `no_show` belum dapat dilakukan: `session_runs` hanya tercipta pada check-in, dan Scheduling belum menyediakan API internal untuk daftar sesi terjadwal yang tidak pernah check-in. Perlu endpoint daftar sesi internal dari Scheduling agar job dapat membuat/mencatat `session.no_show` tanpa mengakses database service lain.
- ATT-14 dan ATT-15 dapat menemukan kandidat per tenant dan menggunakan advisory transaction lock agar scan tidak berjalan bersamaan antar-worker. Katalog `packages/contracts` belum memiliki event reminder/notifikasi untuk N-12 atau alert anomaly; Notification Service juga belum menyediakan API internal pengiriman. Karena itu job belum mengirim, dan hanya melaporkan jumlah kandidat secara log. Perlu event/API notifikasi serta penanda persisten per sesi sebelum keduanya dapat diselesaikan dan diklaim anti-duplikasi untuk pengiriman.
- Evaluasi yang diedit melalui ATT-04 tidak menerbitkan event baru; spesifikasi hanya menetapkan `session.reported` sebagai pemicu satu kali pengiriman laporan. Pengeditan memperbarui data lokal dan tidak mengulang event siklus tertutup.

## ATT-16 — diskusi storage

- Klien S3-compatible tetap berada di `services/attendance-service/src/integrations/storage.js` sesuai lingkup ATT-16. Modul menyediakan upload selfie dan signed URL dengan TTL maksimal 15 menit. Implementasi memakai presigned request SigV4 dan API `fetch` Node, tanpa dependensi S3 tambahan.
- Bila kelak service lain membutuhkan perilaku yang sama, pemindahan atau ekstraksi ke `@arkela/common` perlu dibahas sebagai perubahan fondasi terpisah. Saat ini integrasi tidak dipindah ke packages.

## Temuan uji alur dari UI (30 Des 2026)

- **Usulan fondasi:** bucket object storage (`S3_BUCKET`, bawaan `arkela`) tidak dibuat oleh `docker-compose.yml` maupun skrip setup, sehingga check-in gagal 500 di lingkungan baru. Usul: buat bucket otomatis saat infra dinyalakan.
- `GET /api/v1/attendances/reports` hanya mengembalikan skor di bawah `score_below` (bawaan 3, maks. 5). Layar Jurnal butuh semua laporan; perlu cara meminta tanpa saringan skor.
