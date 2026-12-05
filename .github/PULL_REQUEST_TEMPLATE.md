## Ringkasan

<!-- Apa yang diubah dan mengapa -->

## Tugas

- ID: <!-- mis. SCH-14 -->
- Service: <!-- mis. scheduling-service -->
- PRD: `task/<NN>-<service>/`

## Checklist

- [ ] Hanya mengubah folder service ini (atau PR berlabel `fondasi`)
- [ ] Tidak membuat ulang helper yang sudah ada di `packages/common` / `packages/contracts`
- [ ] Tidak mengedit migrasi lama (hanya menambah `003_*.sql` dst.)
- [ ] Tenant dari token; tabel RLS diakses via `db.withTenant`
- [ ] Event via `enqueueEvent` + konstanta `EVENTS`
- [ ] Uji ditambahkan (termasuk isolasi tenant) dan `npm run verify` lulus
- [ ] Status tugas di `05-tugas.md` diperbarui
