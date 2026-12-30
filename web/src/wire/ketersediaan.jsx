// Ubah slot ketersediaan mingguan tentor (Admin, atau tentor untuk dirinya sendiri).
const DAYS = [[1, 'Senin'], [2, 'Selasa'], [3, 'Rabu'], [4, 'Kamis'], [5, 'Jumat'], [6, 'Sabtu'], [0, 'Minggu']];
const SLOT = /^([01]\d|2[0-3]):[0-5]\d$/;

export function ubahKetersediaan({ api, form, toast, reload }, tutor) {
  const slots = tutor.availabilities || [];
  const textOf = (day) => slots.filter((a) => a.weekday === day).map((a) => `${String(a.start_time).slice(0, 5)}-${String(a.end_time).slice(0, 5)}`).join(', ');
  form({
    title: `Ketersediaan ${tutor.full_name}`,
    note: 'Tulis rentang jam, mis. 08:00-12:00, 13:00-17:00. Kosongkan bila libur.',
    fields: DAYS.map(([day, name]) => ({ name: `d${day}`, label: name, value: textOf(day) })),
    onSubmit: async (v) => {
      const availabilities = DAYS.flatMap(([day, name]) => (v[`d${day}`] || '').split(',').map((part) => part.trim()).filter(Boolean).map((part) => {
        const [start, end] = part.split('-').map((t) => t.trim());
        if (!SLOT.test(start) || !SLOT.test(end)) throw new Error(`${name}: tulis seperti 08:00-12:00`);
        return { weekday: day, start_time: start, end_time: end };
      }));
      await api(`/api/v1/tutors/${tutor.id}/availabilities`, { method: 'PUT', body: { availabilities } });
      toast('Ketersediaan disimpan.');
      reload();
    },
  });
}
