# UI Arkela (web)

React + Vite, terpisah dari workspace npm akar.

```bash
npm install
npm run dev      # http://localhost:5173, permintaan API diteruskan ke gateway :8080
npm run build
```

Buka `/layar` untuk daftar semua layar (Owner, Admin/Manajer, Super Admin, publik, Tentor, Keluarga, Siswa).

## Data asli dan data contoh

Setiap layar menunjukkan sumber datanya. Label "Data contoh dari desain" berarti isinya disalin dari desain Stitch,
bukan dari server.

- **Data asli (baca):** Dashboard, Prospek, Kontrak, Bursa, Jadwal, Presensi, Tentor, Keluarga, Paket, Cabang,
  Invoice, Payroll, Tiket, daftar Tenant, serta daftar di aplikasi Tentor dan Keluarga.
- **Data asli (tulis):** login staf, login OTP tentor, tautan ajaib, login Super Admin, input prospek dan ubah statusnya.
- **Tampilan saja:** layar lain, dan tombol aksi yang menampilkan "belum tersambung ke server".

## Struktur

- `src/screens/*.jsx` — isi tiap layar secara deklaratif; `components/Blocks.jsx` yang merendernya.
- `src/components/Screen.jsx` — kerangka back-office dan aplikasi ponsel, serta tampilan data server.
- `src/pages/` — halaman khusus (login, dashboard, prospek, halaman publik).
