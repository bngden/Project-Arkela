# Catatan User & Master Data Service

Tidak ada berkas fondasi atau service lain yang diubah.

## Impor XLSX (MDS-22 / MDS-23) — SELESAI, dengan keputusan berikut

- **Pustaka:** `exceljs` (baca XLSX) dan `busboy` (multipart) ditambahkan di `package.json` service ini; `package-lock.json` root ikut berubah.
- **Penyimpanan:** berkas asli disimpan di MinIO lewat klien S3 ringan lokal `src/integrations/object-storage.js`
  (SigV4, config `S3_*`; bucket dibuat otomatis bila belum ada). Usul fondasi: pindahkan ke `packages/common` bila service lain butuh.
  Konfirmasi membaca ulang berkas dan memvalidasi ulang, sehingga pratinjau dan eksekusi selalu sepakat.
- **Latar:** `confirm` -> 202, pekerjaan berjalan di proses yang sama (`setImmediate`), 100 keluarga per transaksi,
  SAVEPOINT per keluarga (galat satu keluarga tidak menghentikan yang lain), progres di `import_jobs`.
  Pemulihan setelah restart saat status `running` TIDAK dijamin (belum ada antrean). Usul: job pemulung untuk status `running` lama.
- **Templat:** kolom `nama_keluarga, telepon` (wajib), `email, nama_siswa, jenjang, kelas, sekolah, tanggal_lahir, jenis_kelamin (L/P), sisa_kuota`.
  Satu baris = satu siswa; baris dengan telepon sama digabung jadi satu keluarga. Jenjang dicocokkan lewat kode atau nama.
  Hanya tipe `families` yang didukung (PRD tidak mendefinisikan tipe lain).
- **Persetujuan UU PDP:** keluarga hasil impor dibuat dengan `consent_at` kosong dan `wa_opt_in=false`; persetujuan wajib dikumpulkan terpisah.
- **Batas paket:** `max_active_students` dicek per keluarga selama impor; yang melebihi batas gagal dengan alasan.

## Usulan untuk pemilik Billing (BIL-15)

Masterdata memanggil `POST /internal/quota/migrations` (token layanan, header `Idempotency-Key: import:<import_id>:<n>`) dengan body:

```json
{ "import_id": "uuid", "items": [ { "student_id": "uuid", "family_id": "uuid", "remaining_sessions": 8 } ] }
```

Billing diharapkan mencatat satu entri ledger `reason = 'migration'` per item (idempoten per `import_id` + `student_id`).
Selama BIL-15 belum ada, panggilan gagal ditoleransi: kegagalan dicatat di `import_jobs.errors` (dengan `quota_items`) dan impor tetap `done`.
Kontrak ini perlu dikonfirmasi pemilik Billing.

## Asumsi yang perlu dikonfirmasi

- **MDS-30 master global:** tidak ada tabel master global di migrasi; daftar jenjang & mapel default ada di
  `src/events/default-master.js` (TK, SD, SMP, SMA, UMUM; MTK, IPA, IPS, BIN, BIG, FIS, KIM, BIO, CALISTUNG). Konfirmasi isi final.
- **MDS-24:** tentor dianggap layak bila `approved` dan menguasai SEMUA `subject_ids` yang diminta pada `level_id` itu,
  gender dan kecamatan (`service_districts`, huruf kecil) cocok bila diberikan. Urut rating menurun.
- **Enkripsi kolom `_enc`:** helper AES-256-GCM lokal di `src/crypto.js` dengan kunci `MASTERDATA_DATA_KEY`
  (wajib di production; tanpa kunci hanya kunci dev). Usul fondasi: helper bersama di `packages/common`.
- **Batas paket:** `max_active_tutors` dihitung dari tentor berstatus `approved`; `max_active_students` dari siswa `active`.
  Dicek di bawah `pg_advisory_xact_lock` per tenant; batasnya diambil dari Tenant `GET /internal/plan-limits` (TNT-20).
- **Geocoding (MDS-31):** `GOOGLE_MAPS_API_KEY` dari env. Tanpa key / API gagal -> alamat tersimpan tanpa titik (`needs_pin`),
  pin manual lewat field `pin`.
- **MDS-27:** nomor yang bentrok dengan keluarga lain (bukan lead yang sama) dijawab 409.
- **Catatan medis siswa** disimpan terenkripsi; API hanya memberi `has_medical_notes` dan versi termask.

## Ketergantungan terbuka

- Identity `POST /internal/users` (IDN-15): sudah dikerjakan; MDS-02 memakainya.
- Tenant `GET /internal/plan-limits` (TNT-20) dan `GET /internal/branches/:id` (TNT-18): sudah dikerjakan; dipakai MDS-05/13/21/27.
- Billing `POST /internal/quota/migrations` (BIL-15): belum ada; MDS-23 sudah memanggilnya dan menoleransi kegagalan (lihat di atas).
- **Pemetaan akun login (tanpa ID tugas):** `GET /internal/tutors/by-user/:userId`, `/internal/families/by-parent-user/:userId`, dan
  `/internal/students/by-user/:userId` ditambahkan karena Scheduling dan Attendance sudah memanggilnya. Belum tercantum di PRD `02-api.md`.
- **`GET /api/v1/families/me` (tanpa ID tugas, di luar PRD):** disetujui pemilik repo agar aplikasi Keluarga tahu keluarga milik akun orang tua
  yang login. Hanya peran `parent`; bila akun punya lebih dari satu keluarga, yang paling lama terdaftar yang dikirim.

## Temuan dari UI (30 Des 2026)

- `GET /api/v1/holidays` ditambahkan (belum ada di PRD).
- Tidak ada cara membuat atau menautkan akun login siswa; `POST /api/v1/users` hanya membuat Admin, sehingga aplikasi Siswa tidak bisa dipakai pengguna sungguhan.
