---
description: Kerjakan satu tugas PRD berdasarkan ID (mis. /kerjakan-tugas SCH-14)
argument-hint: <ID-tugas>
---

Kerjakan tugas **$ARGUMENTS** di repo Arkela dengan langkah berikut, tanpa melompati satu pun:

1. Baca `/CLAUDE.md`. Tentukan service dari prefiks ID (IDN identity, TNT tenant, MDS masterdata, CRM contract,
   SCH scheduling, ATT attendance, BIL billing, PAY payroll, NTF notification, GW gateway) dan baca
   `services/<service>/CLAUDE.md`.
2. Buka `task/<NN>-<service>/05-tugas.md` dan pastikan status $ARGUMENTS belum ✅. Baca spesifikasinya di
   `02-api.md`, `03-events.md`, atau `04-aturan-bisnis.md`, serta tabel terkait di `01-database.md`.
3. Cari lokasi kode: `grep -rn "$ARGUMENTS" services/ gateway/`. Jangan membuat rute/handler/tabel baru jika sudah ada.
4. Sebelum menulis helper, cek tabel "Peta fondasi" di `/CLAUDE.md`. Pakai yang sudah ada.
5. Implementasikan dengan pola schemas → repository → service → controller → routes, hanya di folder service tersebut.
6. Tulis uji di `services/<service>/test/` yang mencakup kriteria penerimaan dan isolasi tenant.
7. Jalankan `npm run verify`. Perbaiki sampai lulus.
8. Ubah status $ARGUMENTS menjadi ✅ di `05-tugas.md`, lalu ringkas perubahan (berkas, keputusan, hal yang perlu dicek manusia).

Jika tugas membutuhkan perubahan di `packages/`, `gateway/`, atau service lain: berhenti, tulis usulan di
`task/<NN>-<service>/CATATAN.md`, dan laporkan ke pengguna.
