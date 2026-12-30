# Usulan integrasi untuk SCH-19–SCH-21

- Endpoint SCH-20 menerima `timezone`, `holidays`, dan `reference_point` opsional agar fungsi conflict-check dapat menghitung waktu lokal, melewati hari libur, dan memeriksa jarak antar-lokasi home visit. Pemanggil yang ada belum mengirim data ini. Usulan: Tenant Service menyediakan detail cabang yang memuat timezone dan jam operasional (endpoint TNT-18 saat ini belum diimplementasikan), Master Data menyediakan endpoint internal daftar hari libur per tenant/cabang, lalu Contract Service meneruskan timezone, kalender libur, dan titik alamat pada panggilan conflict-check.
- Tanpa field opsional tersebut, SCH-20 menggunakan `Asia/Jakarta`, daftar libur kosong, dan hanya dapat membandingkan lokasi berdasarkan cabang/ruangan. Periksa jam operasional cabang juga menunggu kontrak internal Tenant Service.

## Usulan integrasi untuk SCH-01–SCH-04

- MDS-24 (`GET /internal/tutors/eligible`) dan MDS-25 (`GET /internal/tutors/:id`) masih `501 NOT_IMPLEMENTED`. SCH-01 dan SCH-03 sudah memakai kedua endpoint melalui internal client; endpoint itu perlu diimplementasikan agar publikasi lowongan dan detail/peringkat pelamar tersedia end-to-end.
- Respons kontrak internal yang ada menyediakan `subject_ids`, tetapi belum menjamin nama mata pelajaran, jenjang/`level_id`, kecamatan, atau tenggat lamaran. SCH-01 memakai data teks jika tersedia, menampilkan fallback non-PII bila tidak, dan saat ini menetapkan tenggat lamaran default 7 hari. Contract Service/Master Data perlu menambahkan snapshot metadata Bursa dan Tenant Service perlu menyediakan kecamatan cabang agar nilai fallback dapat dihindari dan kebijakan tenggat ditetapkan secara resmi.
- Sumber SRS Tabel 5.5 yang tersedia di repo tidak memuat template WhatsApp: tabel bernomor itu tidak ditemukan di berkas tugas, dan PDF arsitektur yang tersedia menggunakan Tabel 5.5 untuk daftar endpoint CRM. SCH-04 saat ini merakit format aman dari kolom job order dan tautan `/j/:code`; minta teks/urutan variabel resmi SRS agar format dapat dicocokkan.
- Definisi rentang “beban kerja” tidak dijelaskan dalam spesifikasi. SCH-03 mengurutkan berdasarkan jumlah sesi tutor berstatus scheduled/on_hold/ongoing dalam 7 hari ke depan; tetapkan horizon resmi bila aturan bisnis menggunakan rentang lain.

## Usulan integrasi untuk SCH-05–SCH-10

- SCH-05–SCH-07 membutuhkan pemetaan `user_id` dari token ke `tutor_id`. JWT hanya menyediakan user ID, sedangkan MDS-24/MDS-25 saat ini `501`; respons MDS-25 juga belum menjanjikan field `user_id`. Tambahkan endpoint lookup internal berdasarkan user ID atau sertakan `user_id` dalam respons MDS-24/MDS-25. Hingga tersedia, Scheduling gagal tertutup bila identitas tentor tidak dapat dicocokkan.
- SCH-08 dan SCH-10 juga membutuhkan MDS-25 yang berfungsi untuk memastikan profil tentor masih `approved`. SCH-08 menggunakan MDS-24 untuk menguji ulang kelayakan, namun MDS-24 masih belum diimplementasikan.
- Aturan bisnis mengharuskan pengecekan ketersediaan tentor serta jam operasional cabang. Master Data belum memiliki endpoint internal ketersediaan tentor; Tenant Service TNT-18 (`GET /internal/branches/:id`) juga masih `501`. Tambahkan kontrak internal tersebut agar SCH-08/SCH-10 dapat menolak bentrok availability dan jadwal cabang secara lengkap. SCH-10 saat ini memeriksa bentrok sesi, menyimpan zona waktu/libur yang dikirim pemanggil, dan memakai default `Asia/Jakarta` serta kalender libur kosong bila tidak dikirim.
- PWA/SPA tidak ada di repo, sehingga tidak ada path halaman frontend resmi untuk tujuan SCH-09. Endpoint ini sementara mengarahkan ke path relatif aman `/job-orders/:code` dan menambahkan `?status=filled` untuk tiket terisi; sinkronkan path tersebut dengan route PWA saat aplikasinya tersedia.

## Usulan integrasi untuk SCH-11–SCH-18

- Dokumen tugas yang tersedia hanya menyebut FR-TTR-11 dan FR-ORT-08 tanpa definisi aturan atau kriteria waktunya; PDF arsitektur juga tidak memuat teks SRS tersebut. SCH-17 menerapkan pengajuan oleh tentor/keluarga yang terhubung ke sesi, hanya untuk sesi terjadwal, dan memakai batas minimum 2 jam sebagai asumsi dari aturan pembatalan default di PRD. Konfirmasi cutoff dan aturan izin dari SRS diperlukan.
- JWT hanya menyediakan `user_id`; Master Data belum menyediakan pemetaan internal dari user ke `tutor_id`, keluarga, atau siswa. SCH-12/13/17 memakai usulan endpoint `GET /internal/tutors/by-user/:userId`, `/internal/families/by-parent-user/:userId`, dan `/internal/students/by-user/:userId`. Master Data perlu menyediakan kontrak tersebut (serta `user_id` dalam profil tutor) agar pemeriksaan kepemilikan dapat berjalan end-to-end. Sampai tersedia, permintaan gagal tertutup.
- SCH-15 dan persetujuan substitusi SCH-18 memanggil profil tutor, daftar tutor eligible, serta detail kontrak melalui klien internal. MDS-24/MDS-25 dan endpoint internal Contract yang dibutuhkan masih belum tersedia/501 pada service upstream. Implementasi memvalidasi status approved dan kelayakan bila respons upstream tersedia; upstream perlu melengkapi endpoint tersebut.
- Master Data belum menyediakan jadwal ketersediaan tutor dan Tenant Service TNT-18 (`GET /internal/branches/:id`) belum mengembalikan jam operasional. Karena itu endpoint perubahan sesi memeriksa bentrok sesi, siswa, ruangan, kelayakan tutor, dan jeda perjalanan 30 menit, tetapi pemeriksaan availability tutor dan jam buka cabang masih membutuhkan integrasi upstream.

## Usulan integrasi untuk SCH-22–SCH-32

- Katalog payload `session.reported` meminta status menjadi `reported` dari `ongoing`, tetapi mesin status di `04-aturan-bisnis.md` hanya mengizinkan `ongoing → done → reported`. Implementasi mengikuti mesin status dan mencatat kedua transisi dalam satu transaksi. Samakan aturan SRS atau katalog bila satu transisi langsung memang dimaksudkan.
- SCH-25 meminta Admin diberi peringatan ketika tutor suspended/blocked masih memiliki sesi mendatang, tetapi katalog tidak menyediakan event notifikasi Scheduling dan skema service tidak memiliki tabel pemberitahuan Admin. Saat ini handler menulis warning terstruktur ke logger; tambahkan kontrak notifikasi yang jelas bila peringatan harus muncul pada UI Admin.
- `invoice.paid` hanya membawa `quota_added`; tidak ada zona waktu, kalender hari libur, atau pola jadwal baru. SCH-32 melanjutkan sesi `on_hold` dan menambah sesi menurut pola aktif yang tersimpan dengan zona default `Asia/Jakarta` dan tanpa hari libur. Billing/Contract perlu mengirim atau menyediakan kalender/pola yang otoritatif bila kebijakan penjadwalan memerlukan data tersebut.
- Event `quota.exhausted` mengizinkan `unpaid_invoice_id: null`. SCH-31 hanya melakukan hard-lock bila invoice belum lunas tersedia, mengikuti aturan hard-lock pada alur Contract/Billing; sepakati perilaku untuk kuota nol tanpa invoice tertunggak.

## Usulan fondasi untuk SCH-33–SCH-34

- Katalog event tidak memiliki `job_order.expired`, dan tabel `job_orders` tidak memiliki tabel riwayat status. SCH-33 mengubah hanya tiket `open` yang `apply_deadline <= now()` menjadi `expired` dalam transaksi tenant; tidak ada event atau riwayat tambahan yang dapat diterbitkan/dicatat sesuai skema saat ini.
- Master Data punya `packages.billing_scheme` dan `contract.created` membawa `package_id`, tetapi endpoint MDS-26 (`GET /internal/packages/:id`) masih `501 NOT_IMPLEMENTED`. SCH-34 menyimpan `package_id` pada snapshot lewat migrasi service-local `003_contract_snapshot_package_id.sql`, meminta billing scheme lewat internal client, dan hanya menggulung kontrak yang terverifikasi `monthly`; bila MDS-26 belum tersedia, kontrak dilewati dengan warning. Job memakai `generateSessions` dengan horizon 4 minggu dan menolak duplikasi lewat pemeriksaan sesi dalam transaksi terkunci. Implementasi penuh masih menunggu MDS-26 aktif.
- Payload kontrak dan sumber Tenant belum menyediakan zona waktu maupun kalender libur cabang. SCH-34 sementara memakai zona `Asia/Jakarta` dan tanpa hari libur; sediakan nilai zona waktu dan kalender libur resmi sebelum pemakaian rolling lintas zona/cabang.
- Belum ada event `job_order.expired` di katalog; bila consumer lain perlu tahu tiket kedaluwarsa, tambahkan event dan producer melalui perubahan fondasi/contracts terkoordinasi.

## Perluasan akses SCH-11 (30 Des 2026)

- `GET /api/v1/sessions` kini juga untuk Orang Tua dan Siswa, dibatasi ke keluarga atau sesi mereka sendiri, karena aplikasi mereka membutuhkan daftar jadwal. PRD (`02-api.md`) masih menulis Owner dan Admin saja; perlu disepakati tim.

## Endpoint daftar tambahan (30 Des 2026)

- `GET /api/v1/reschedule-requests`: Owner/Admin melihat pengajuan di cabangnya; tentor dan orang tua hanya miliknya. Belum ada di PRD.
