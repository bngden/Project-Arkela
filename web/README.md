# UI Arkela (web)

React + Vite, terpisah dari workspace npm akar.

```bash
npm install
npm run dev      # http://localhost:5173, permintaan API diteruskan ke gateway :8080
npm run build
```

Buka `/layar` untuk daftar semua layar.

## Tampilan desain dan data asli

- **Desain (bawaan):** halaman di `public/desain/` adalah ekspor Stitch apa adanya (CSS dan interaksinya ikut),
  ditampilkan dalam `<iframe>`. **Isinya data contoh, bukan data server.** `public/desain/bridge.js` menghubungkan
  klik menu ke rute aplikasi; tombol yang belum punya aksi menampilkan "belum tersambung".
- **Data asli:** tombol "Lihat data asli" muncul untuk akun yang sesuai pada layar yang punya sumber data
  (`src/screens/live.jsx`); tampilannya tabel/daftar polos.
- **Selalu tersambung ke server:** login staf, OTP tentor, tautan ajaib, login Super Admin, Dashboard, dan Prospek.

## Membuat ulang halaman desain

```bash
node scripts/build-design.mjs <folder hasil ekstrak zip Stitch>
```

Skrip mengompilasi Tailwind per layar, jadi tidak memakai CDN Tailwind. Font tetap dari Google Fonts.
Rute tiap layar diatur di `src/screens/design.jsx`.
