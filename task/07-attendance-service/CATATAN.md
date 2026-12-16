# Catatan implementasi Attendance & Session Service

## ATT-01 sampai ATT-04

- Tenant Service `GET /internal/settings` (TNT-19) masih mengembalikan `NOT_IMPLEMENTED`. Check-in menggunakan default PRD saat endpoint tersebut memang belum diimplementasikan: radius geofence 200 m, toleransi akurasi 100 m, dan batas telat 10 menit. Kegagalan upstream selain `NOT_IMPLEMENTED` tetap diteruskan.
- `session.reported` dari Attendance divalidasi terhadap katalog `packages/contracts`: payload berisi session/contract/tutor/branch, mode, substitution, waktu mulai, durasi aktual, waktu laporan, dan evaluasi setiap siswa. Payload juga sesuai dengan kebutuhan Scheduling Service. Handler Scheduling menerima status `done` ke `reported`; bila sesi masih `ongoing`, handler Scheduling lebih dulu mencatat `done`, lalu `reported`. ATT-03 mensyaratkan check-out sehingga Attendance mengirim laporan dari status `done`.
- `tutor_id` pada sesi adalah ID profil Master Data, sedangkan token memuat `userId`. Verifikasi memakai pola Scheduling Service melalui `GET /internal/tutors/by-user/:userId`. Rute pemetaan ini belum tercantum dalam rute maupun tugas Master Data; sampai tersedia, alur hanya bisa langsung diverifikasi bila kedua ID kebetulan sama. Perlu menambahkan endpoint pemetaan profil tentor sebagai pekerjaan upstream.
- ATT-09 memakai pemetaan Master Data `GET /internal/families/by-parent-user/:userId` atau `GET /internal/students/by-user/:userId`, mengikuti pola yang dipakai Scheduling. Kedua rute pemetaan belum tercantum pada rute Master Data saat ini. Jika rute tidak tersedia atau profil anak tidak dapat dipastikan, endpoint menolak akses dan tidak mengembalikan laporan; Master Data perlu menyediakan relasi akun-ke-anak.
- Evaluasi yang diedit melalui ATT-04 tidak menerbitkan event baru; spesifikasi hanya menetapkan `session.reported` sebagai pemicu satu kali pengiriman laporan. Pengeditan memperbarui data lokal dan tidak mengulang event siklus tertutup.

## ATT-16 — diskusi storage

- Klien S3-compatible tetap berada di `services/attendance-service/src/integrations/storage.js` sesuai lingkup ATT-16. Modul menyediakan upload selfie dan signed URL dengan TTL maksimal 15 menit. Implementasi memakai presigned request SigV4 dan API `fetch` Node, tanpa dependensi S3 tambahan.
- Bila kelak service lain membutuhkan perilaku yang sama, pemindahan atau ekstraksi ke `@arkela/common` perlu dibahas sebagai perubahan fondasi terpisah. Saat ini integrasi tidak dipindah ke packages.
