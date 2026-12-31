export function published(site, type) {
  return (site.sections || []).filter((section) => section.type === type)
    .flatMap((section) => section.items || [])
    .filter((item) => item.published === true && typeof item.title === 'string' && item.title.trim()
      && typeof item.body === 'string' && item.body.trim());
}

export function application(site, title) {
  const subject = encodeURIComponent('Lamaran tentor - ' + title);
  const body = encodeURIComponent('Saya ingin melamar posisi ' + title + '.\nNama: \nPengalaman mengajar: \nKontak: ');
  if (/^[\w.+-]+@[\w.-]+\.[a-z]+$/i.test(site.contact_email || '')) {
    return ['email', 'mailto:' + site.contact_email + '?subject=' + subject + '&body=' + body];
  }
  if (/^62\d{8,13}$/.test(site.contact_phone || '')) {
    return ['WhatsApp', 'https://wa.me/' + site.contact_phone + '?text=' + body];
  }
  return null;
}

export function captcha(doc, form, sitekey, contact) {
  const box = form.querySelector('#captcha');
  const button = form.querySelector('[type="submit"]');
  let token = '';
  let widget;
  function update(value, message) {
    token = value;
    button.disabled = !token;
    status.textContent = message;
  }
  const status = doc.createElement('p');
  const mount = doc.createElement('div');
  box.replaceChildren(mount, status);
  const failed = () => update('', 'Verifikasi tidak tersedia. Muat ulang halaman.' + contact);
  if (!sitekey) {
    update('', 'Pendaftaran online belum aktif.' + contact);
    return;
  }
  update('', 'Menunggu verifikasi keamanan…');
  const script = doc.createElement('script');
  script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  script.onerror = failed;
  script.onload = () => {
    try {
      widget = doc.defaultView.turnstile.render(mount, {
        sitekey,
        callback: (value) => update(value, ''),
        'expired-callback': () => update('', 'Verifikasi kedaluwarsa. Silakan verifikasi ulang.'),
        'error-callback': failed,
      });
    } catch {
      failed();
    }
  };
  doc.head.append(script);
  return {
    take() {
      const value = token;
      update('', 'Mengirim pendaftaran…');
      return value;
    },
    reset() {
      update('', 'Menunggu verifikasi keamanan…');
      doc.defaultView.turnstile.reset(widget);
    },
    ready: () => Boolean(token),
  };
}
