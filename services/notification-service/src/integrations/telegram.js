'use strict';

// NTF-32 — Klien Telegram untuk pengujian kanal alternatif.
function telegram(token, request = fetch) {
  if (!/^\d+:[\w-]+$/.test(token)) throw new Error('Format token salah. Salin seluruh token dari BotFather.');
  async function call(method, body = {}) {
    let result;
    try {
      const response = await request('https://api.telegram.org/bot' + token + '/' + method, {
        method: 'POST',
        headers: body instanceof FormData ? {} : { 'Content-Type': 'application/json' },
        body: body instanceof FormData ? body : JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(12000),
      });
      result = await response.json();
    } catch {
      // Galat jaringan dapat menyertakan URL yang memuat token.
      throw new Error('Telegram tidak merespons. Periksa koneksi dan chat sebelum mencoba lagi.');
    }
    if (!result.ok) {
      const messages = {
        401: 'Token ditolak. Cek token BotFather.',
        403: 'Bot tidak diizinkan mengirim pesan. Buka blokir dan tekan Start.',
        409: 'Ada webhook atau proses lain yang menerima pesan bot. Gunakan bot khusus tes.',
        429: 'Terlalu banyak permintaan. Tunggu sebentar sebelum mencoba lagi.',
      };
      throw new Error(messages[result.error_code] || 'Telegram menolak permintaan ' + method);
    }
    return result.result;
  }

  return {
    me: () => call('getMe'),
    async privateChat(code) {
      const updates = await call('getUpdates', { timeout: 0 });
      const match = updates.find(
        ({ message: m }) => m?.chat?.type === 'private' && m.from?.id === m.chat.id && !m.from.is_bot && m.text === code,
      );
      if (!match) throw new Error('Kode belum ditemukan. Kirim kode di chat pribadi bot lalu ulangi tes dengan kode baru.');
      return match.message.chat.id;
    },
    async send(chat_id, text, checkout, document) {
      const payload = { chat_id, text, link_preview_options: { is_disabled: true } };
      if (checkout) payload.reply_markup = { inline_keyboard: [[{ text: 'Bayar Sekarang • Sandbox', url: checkout }]] };
      if (document) {
        const form = new FormData();
        form.set('chat_id', String(chat_id));
        form.set('caption', text);
        form.set('document', new Blob([document.bytes], { type: 'application/pdf' }), document.name);
        if (payload.reply_markup) form.set('reply_markup', JSON.stringify(payload.reply_markup));
        return (await call('sendDocument', form)).message_id;
      }
      const sent = await call('sendMessage', payload);
      return sent.message_id;
    },
    async testInvoice(code) {
      return this.send(
        await this.privateChat(code),
        'ARKELA | UJI TELEGRAM\n\nInvoice contoh INV/DEMO/001\nTotal Rp50.000\n\nIni hanya tes. Tidak ada tagihan atau pembayaran nyata.',
      );
    },
  };
}

module.exports = { telegram };
