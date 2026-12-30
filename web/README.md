# Arkela Web

Antarmuka Arkela (React + Vite). Saat ini: login Owner/Admin, dashboard operasional, dan Prospek (CRM).

```bash
cd web
npm install
npm run dev     # http://localhost:5173, /api diteruskan ke gateway :8080
```

Backend harus berjalan (`npm run dev` di root). Tenant development default `demo`;
ganti dengan variabel lingkungan `VITE_TENANT_SLUG`.

Catatan: `npm run lint` di root juga akan memeriksa `web/dist/`. Hapus folder itu setelah
`npm run build`, atau tambahkan `web/dist/**` ke `eslint.config.js` lewat PR `fondasi`.
