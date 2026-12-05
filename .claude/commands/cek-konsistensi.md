---
description: Periksa apakah perubahan saat ini melanggar aturan fondasi Arkela
---

1. Jalankan `npm run check` dan `git diff --stat`.
2. Untuk setiap berkas yang berubah, pastikan:
   - berada di folder service yang sedang dikerjakan (atau PR berlabel fondasi);
   - tidak membuat ulang fungsi yang sudah ada di `packages/common` / `packages/contracts` (cek tabel di `/CLAUDE.md`);
   - tidak menulis string event, port, atau nama database service lain secara manual;
   - tidak mengedit migrasi lama (hanya menambah `003_*.sql` dst.);
   - akses tabel ber-RLS memakai `db.withTenant(req.tenantId, ...)`.
3. Laporkan pelanggaran beserta perbaikan yang disarankan. Jangan memperbaiki file di luar folder service tanpa izin.
