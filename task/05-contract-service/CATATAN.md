# Usulan kontrak internal Master Data

CRM-07 perlu memastikan setiap `student_id` benar-benar anggota `family_id`, dan CRM-09 perlu mencocokkan kontrak dengan `parent_user_id` untuk akses Orang Tua. Kontrak API yang tersedia saat ini hanya mendefinisikan `GET /internal/families/:id/contacts` untuk data kontak (nama, nomor WA, opt-in); responsnya tidak menjanjikan daftar siswa atau `parent_user_id`.

Usulan untuk PR fondasi Master Data: tambahkan endpoint internal baca keluarga yang mengembalikan `family_id`, `parent_user_id`, `student_ids`, dan data keluarga minimum. Sampai kontrak itu tersedia, CRM-07 mencocokkan siswa jika respons keluarga menyertakan `student_ids` atau jika kontrak dikaitkan ke lead/trial; CRM-09 menolak akses Orang Tua jika identitas pemilik keluarga tidak tersedia (fail-closed).

## Usulan fondasi untuk CRM-18 dan CRM-19

- CRM-18 memerlukan event yang dapat dimakan Notification Service untuk membuat notifikasi in-app Admin tentang prospek yang belum ditindaklanjuti. Katalog `@arkela/contracts` saat ini tidak memiliki event itu, dan Notification Service belum memiliki API internal untuk membuat notifikasi. Usulan: tambahkan event khusus (misalnya `lead.follow_up_reminder`) beserta payload `lead_id`, `branch_id`, `source`, `status`, dan `last_status_changed_at`, tambahkan producer contract dan subscription/handler notification. Sampai kontrak tersedia, CRM-18 hanya mencatat aktivitas reminder sebagai deduplikasi/audit; notifikasi belum dikirim.
- CRM-19 meminta kontrak paused akibat kuota habis dapat menjadi completed setelah 14 hari. Mesin status `contract` di `packages/contracts` saat ini melarang `paused -> completed`. Usulan: tambahkan transisi tersebut di mesin status melalui perubahan fondasi dan tes kontrak. Sampai disetujui, job hanya menyelesaikan kontrak active dengan `end_date` yang telah lewat dan melewati kontrak paused dengan aman.

## Temuan dari UI (30 Des 2026)

- `GET /api/v1/trials` ditambahkan (belum ada di PRD).
- `GET /api/v1/contracts/:id` kini hanya mengirim `tutor_fee_per_session` ke Owner/Admin. Akun Orang Tua masih menerima `custom_price_reason` (catatan internal); perlu keputusan tim apakah ikut disaring.
