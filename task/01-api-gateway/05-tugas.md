# 05 — Daftar Tugas API Gateway

Rincian fungsi ada di [PRD.md](PRD.md).

## Tabel tugas

| ID | Tugas | Status |
|---|---|---|
| GW-01 | Routing + proxy + `/internal` diblokir | ✅ Fondasi |
| GW-02 | Verifikasi JWT + kebijakan akses + header konteks | ✅ Fondasi |
| GW-03 | Resolusi tenant (slug/host) dengan cache | ✅ Fondasi |
| GW-04 | Rate limit umum & login | ✅ Fondasi |
| GW-05 | Rate limit memakai Redis store (agar konsisten saat gateway > 1 instance) | ⬜ Belum |
| GW-06 | Penggabungan dokumen OpenAPI semua service di `/docs` (NFR-28) | ⬜ Belum |

