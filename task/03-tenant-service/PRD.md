# PRD — Tenant & Subscription Service

> **Status:** ⬜ Belum mulai · **Penanggung jawab:** _(isi nama & NIM)_ · **Kode:** `services/tenant-service` · **Port:** 3002 · **DB:** `tenant_db` · **ID tugas:** `TNT-xx`

## 1. Ringkasan

Mengelola siklus hidup tenant (lembaga), paket langganan dan batasnya, penagihan langganan Arkela ke tenant, cabang dan ruangan, kebijakan operasional, feature flag, konten Web Company Profile, serta resolusi host ke tenant untuk API Gateway.

## 2. Referensi

- Dokumen Arsitektur Microservices Arkela (folder `docs/`), Bab 5 dan Bab 8.
- SRS Arkela v2.0: FR-SA-02, FR-SA-03, FR-SA-04, FR-SA-05, FR-SA-06, FR-OWN-01, FR-OWN-03, FR-OWN-04, FR-OWN-07, FR-OWN-12, FR-WEB-01, Bab 3.3 Multi-Tenancy.

## 3. Ruang lingkup

**Termasuk:**

- Registrasi tenant oleh Super Admin (trial 14 hari, Cabang Utama otomatis, akun Owner via Identity).
- Status tenant trial/active/past_due/suspended/terminated sesuai SRS Tabel 7.1.
- Paket langganan & penegakan batas (cabang, tentor aktif, siswa aktif) dengan galat PLAN_LIMIT_REACHED.
- Invoice langganan H-7, masa tenggang 7 hari, penangguhan otomatis (FR-SA-04).
- Cabang (kode, koordinat, jam operasional) dan ruangan.
- Kebijakan operasional kunci-nilai (radius geofence, ambang kuota kritis, batas evaluasi, tanggal tutup buku, dsb.).
- Feature flag per tenant dan konten Web Company Profile.
- Resolusi host/slug -> tenant untuk gateway (/internal/tenants/resolve).

**Tidak termasuk (milik service lain):**

- Tagihan kepada orang tua (Billing & Payment).
- Akun login Owner (Identity & Access; dipanggil via /internal/users).

## 4. Dependensi

- Identity & Access (POST /internal/users)
- Notification & Reporting (undangan via event tenant.created)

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
| Endpoint (publik + internal) | 19 |
| Event diterbitkan | 4 |
| Event dilanggani | 0 |
| Job terjadwal | 2 |
| Tabel domain | 13 |

## 7. Kriteria penerimaan

- [ ] Membuat tenant dengan slug terpakai menghasilkan 409 CONFLICT dan tenant tidak dibuat.
- [ ] Tenant paket Starter yang membuat cabang kedua menerima PLAN_LIMIT_REACHED.
- [ ] Tenant yang melewati H+7 tanpa pelunasan otomatis suspended dan tercatat di platform_audit_logs.
- [ ] /internal/tenants/resolve?slug=demo mengembalikan tenant demo hasil seed.

## 8. Definition of Done (berlaku semua tugas)

1. Kriteria penerimaan tugas lulus di lingkungan lokal (docker compose).
2. Uji otomatis ditulis (unit + integrasi), termasuk uji isolasi tenant (data tenant lain tidak dapat diakses).
3. Validasi hak akses di backend (middleware rute sudah disiapkan; cek kepemilikan data di service).
4. Tidak ada SQL ke database service lain; data lintas service lewat klien internal atau event.
5. `npm run lint` dan `npm test` lulus; status di `05-tugas.md` diperbarui.
