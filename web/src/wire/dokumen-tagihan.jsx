// BIL-02. Minta tautan privat baru setiap kali dokumen dibuka.
export async function bukaDokumen(api, toast, id, kuitansi = false) {
  try {
    const detail = await api(`/api/v1/invoices/${id}`);
    const url = kuitansi ? detail.payments.find((p) => p.receipt_id)?.receipt_url : detail.pdf_url;
    if (!url) return toast('PDF belum tersedia. Coba lagi dalam beberapa detik.');
    if (!/^https?:\/\//i.test(url)) return toast('Alamat dokumen tidak valid.');
    window.open(url, '_blank', 'noopener,noreferrer');
  } catch (err) {
    toast(err.message);
  }
}
