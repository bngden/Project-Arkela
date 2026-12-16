# Usulan kontrak internal Master Data

CRM-07 perlu memastikan setiap `student_id` benar-benar anggota `family_id`, dan CRM-09 perlu mencocokkan kontrak dengan `parent_user_id` untuk akses Orang Tua. Kontrak API yang tersedia saat ini hanya mendefinisikan `GET /internal/families/:id/contacts` untuk data kontak (nama, nomor WA, opt-in); responsnya tidak menjanjikan daftar siswa atau `parent_user_id`.

Usulan untuk PR fondasi Master Data: tambahkan endpoint internal baca keluarga yang mengembalikan `family_id`, `parent_user_id`, `student_ids`, dan data keluarga minimum. Sampai kontrak itu tersedia, CRM-07 mencocokkan siswa jika respons keluarga menyertakan `student_ids` atau jika kontrak dikaitkan ke lead/trial; CRM-09 menolak akses Orang Tua jika identitas pemilik keluarga tidak tersedia (fail-closed).
