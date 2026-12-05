# PRD — User & Master Data Service

> **Status:** ⬜ Belum mulai · **Penanggung jawab:** _(isi nama & NIM)_ · **Kode:** `services/masterdata-service` · **Port:** 3003 · **DB:** `masterdata_db` · **ID tugas:** `MDS-xx`

## 1. Ringkasan

Sumber tunggal data master: profil tentor (status, tingkatan, kompetensi, ketersediaan, area layanan), keluarga dan alamat bergeokode, siswa dan profil pedagogis, master akademik (jenjang, mapel, bab), paket belajar dan tarif, kalender libur, serta impor data massal Excel.

## 2. Referensi

- Dokumen Arsitektur Microservices Arkela (folder `docs/`), Bab 5 dan Bab 8.
- SRS Arkela v2.0: FR-ADM-02, FR-ADM-03, FR-ADM-04, FR-ADM-05, FR-ADM-06, FR-ADM-22, FR-TTR-03, FR-TTR-04, FR-SA-08.

## 3. Ruang lingkup

**Termasuk:**

- CRUD tentor + verifikasi dokumen + status pending/approved/suspended/blocked/archived.
- Kompetensi mapel-jenjang, ketersediaan mingguan, tanggal berhalangan, area layanan (kecamatan).
- Keluarga, alamat (geokode Google Places/Geocoding, simpan Place ID + titik), siswa.
- Master jenjang, mapel, bab (topik) per tenant; disalin dari master global saat tenant dibuat.
- Paket belajar: tipe kelas, durasi, kuota, harga per sesi, net fee tentor, transport, biaya pendaftaran.
- Kalender libur lembaga/cabang.
- Impor XLSX maks. 5.000 baris dengan pratinjau galat per baris (berjalan di latar).
- Endpoint internal untuk kelayakan tentor (Bursa), data paket, kontak keluarga/tentor.

**Tidak termasuk (milik service lain):**

- Akun login (Identity & Access; dibuat via POST /internal/users).
- Harga yang sudah disepakati di kontrak (snapshot di CRM & Contract).

## 4. Dependensi

- Identity & Access (/internal/users)
- Tenant & Subscription (/internal/plan-limits)
- Google Maps Platform (geocoding)

## 5. Isi folder PRD ini

| Berkas | Isi |
|---|---|
| [01-database.md](01-database.md) | Tabel, kolom, PK/FK, RLS (migrasi sudah tersedia) |
| [02-api.md](02-api.md) | Endpoint publik & internal, akses, aturan, contoh |
| [03-events.md](03-events.md) | Event yang diterbitkan & dilanggani + payload |
| [04-aturan-bisnis.md](04-aturan-bisnis.md) | Aturan bisnis, mesin status, job terjadwal |
| [05-tugas.md](05-tugas.md) | Daftar tugas berurutan + status (diperbarui saat dikerjakan) |

## 6. Ringkasan angka

| Item | Jumlah |
|---|---|
| Endpoint (publik + internal) | 29 |
| Event diterbitkan | 3 |
| Event dilanggani | 1 |
| Job terjadwal | 0 |
| Tabel domain | 16 |

## 7. Kriteria penerimaan

- [ ] Tentor laki-laki tidak muncul di /internal/tutors/eligible?gender=female.
- [ ] Menambah siswa aktif melebihi batas paket menghasilkan PLAN_LIMIT_REACHED.
- [ ] Impor 1.000 baris valid selesai < 2 menit; baris galat dilaporkan dengan alasannya.

## 8. Definition of Done (berlaku semua tugas)

1. Kriteria penerimaan tugas lulus di lingkungan lokal (docker compose).
2. Uji otomatis ditulis (unit + integrasi), termasuk uji isolasi tenant (data tenant lain tidak dapat diakses).
3. Validasi hak akses di backend (middleware rute sudah disiapkan; cek kepemilikan data di service).
4. Tidak ada SQL ke database service lain; data lintas service lewat klien internal atau event.
5. `npm run lint` dan `npm test` lulus; status di `05-tugas.md` diperbarui.
