# Panduan Kontribusi

## Branch

| Jenis | Pola nama | Contoh |
|---|---|---|
| Fitur service | `feat/<service>-<ID>` | `feat/scheduling-SCH-14` |
| Perbaikan | `fix/<service>-<ID>` | `fix/billing-BIL-10` |
| Fondasi (packages, gateway, infra) | `fondasi/<topik>` | `fondasi/event-baru-quota` |
| Dokumen | `docs/<topik>` | `docs/prd-payroll` |

`main` dilindungi: wajib PR, minimal 1 review, dan CI hijau.

## Commit

Format [Conventional Commits](https://www.conventionalcommits.org/) dengan ID tugas:

```
feat(scheduling): reschedule satu sesi [SCH-14]
fix(billing): validasi signature webhook midtrans [BIL-10]
```

## Alur satu tugas

1. Ambil tugas di `task/<service>/05-tugas.md`, ubah status menjadi `🟨 Dikerjakan (nama)` lewat commit pertama.
2. Kerjakan HANYA di `services/<service>/` (lihat `CLAUDE.md`).
3. Tulis/ubah uji di `services/<service>/test/`.
4. Jalankan `npm run verify` (check + lint + test).
5. Ubah status menjadi `✅ Selesai`, buka PR memakai templat, minta review penanggung jawab service terkait.

## Pull Request

- Satu PR = satu tugas (atau beberapa tugas kecil yang saling terkait di service yang sama).
- PR yang mengubah `packages/`, `gateway/`, `infra/`, `docker-compose.yml`, atau `task/*/0[1-3]-*.md` service lain
  wajib berlabel `fondasi` dan disetujui pemilik fondasi.
- Jangan pernah commit `.env` atau `infra/keys/*.pem`.

## Mengubah kontrak (event, kode galat, peran, routing)

1. Buka PR `fondasi/...` yang mengubah `packages/contracts/src/*` + dokumen `task/` yang terdampak.
2. Penerbit dan semua pelanggan event harus menyetujui.
3. Setelah merge, masing-masing service menyesuaikan di PR terpisah.
