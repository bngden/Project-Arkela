# PRD — API Gateway (infrastruktur)

> **Status:** ✅ Berjalan di fondasi · **Kode:** `gateway/` · **Port:** 8080 · **ID tugas:** `GW-xx`
> API Gateway adalah komponen infrastruktur dan **tidak dihitung** sebagai salah satu dari 9 microservice inti.

## 1. Fungsi

Pintu masuk tunggal untuk semua klien dan webhook eksternal:

1. `X-Request-Id` untuk setiap permintaan (diteruskan ke service & event).
2. Header keamanan (helmet), CORS, rate limit umum (300/menit/IP) dan ketat untuk login/OTP (20/10 menit).
3. Pencocokan rute dari `GATEWAY_ROUTES` (`packages/contracts/src/gateway-routes.js`); `/internal/*` selalu ditolak.
4. Resolusi tenant dari host `<slug>.<BASE_DOMAIN>` atau domain kustom (cache 60 detik). Development: header `X-Tenant-Slug`.
5. Verifikasi JWT RS256 via JWKS Identity; pencabutan seketika via Redis `tv:<user_id>`.
6. Kebijakan akses per rute: `public`, `tenant` (tid token = tenant host, tenant tidak suspended), `platform` (super_admin), `any`.
7. Menghapus header konteks kiriman klien lalu mengisi `X-Tenant-Id`, `X-Tenant-Slug`, `X-User-Id`, `X-Roles`.
8. Proxy ke service tujuan (timeout 10 detik, 503 bila service mati).

## 2. Kebijakan akses

| access | Token | Tenant host | Keterangan |
|---|---|---|---|
| `public` | tidak diperlukan | diteruskan bila ada | login, OTP, situs publik, formulir, webhook |
| `tenant` | wajib, `typ=user` | wajib, `tid` harus sama, status bukan suspended/terminated | API operasional lembaga |
| `platform` | wajib, peran `super_admin` | tidak dipakai | Konsol Platform `/platform/api/v1/*` |
| `any` | wajib | bila ada, `tid` harus sama | `/api/v1/me`, notifikasi |

Token layanan (`typ=service`) selalu ditolak dari luar.

## 3. Daftar tugas

| ID | Tugas | Status |
|---|---|---|
| GW-01 | Routing + proxy + `/internal` diblokir | ✅ Fondasi |
| GW-02 | Verifikasi JWT + kebijakan akses + header konteks | ✅ Fondasi |
| GW-03 | Resolusi tenant (slug/host) dengan cache | ✅ Fondasi |
| GW-04 | Rate limit umum & login | ✅ Fondasi |
| GW-05 | Rate limit memakai Redis store (agar konsisten saat gateway > 1 instance) | ⬜ Belum |
| GW-06 | Penggabungan dokumen OpenAPI semua service di `/docs` (NFR-28) | ⬜ Belum |

## 4. Kriteria penerimaan

- [x] Path `/internal/...` dari luar dijawab 404 `ROUTE_NOT_FOUND`.
- [x] Token tenant A ke host tenant B dijawab 403 `TENANT_MISMATCH` (uji `gateway/test/policy.test.js`).
- [x] Tenant suspended dijawab 403 `TENANT_SUSPENDED`.
- [ ] Setelah peran staf diubah (IDN-11), token lama dijawab 401 `TOKEN_REVOKED` (butuh IDN-11).
