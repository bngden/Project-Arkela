import { URL } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { published, application, captcha } from '../src/wire/public-site.mjs';

test('hanya isi terbit lengkap dan sesuai bagian ditampilkan', () => {
  const item = { published: true, title: 'Kimia', body: 'SMA' };
  const sections = [{ type: 'lowongan', items: [item, { ...item, published: false }, { ...item, body: ' ' }] }];
  assert.deepEqual(published({ sections }, 'lowongan'), [item]);
  assert.deepEqual(published({ sections }, 'cabang'), []);
  assert.deepEqual(published({}, 'testimoni'), []);
});

test('lamaran memakai kontak tenant dan judul tidak menambah parameter URL', () => {
  const site = { contact_email: 'hr@example.org', contact_phone: '628123456789' };
  const url = new URL(application(site, 'IPA &bcc=abc')[1]);
  assert.equal(url.pathname, site.contact_email);
  assert.equal(url.searchParams.has('bcc'), false);
  assert.equal(new URL(application({ contact_phone: site.contact_phone }, 'IPA')[1]).host, 'wa.me');
  assert.equal(application({}, 'IPA'), null);
});

test('CAPTCHA menolak token kosong, kedaluwarsa dan pemakaian ulang', () => {
  let callbacks, reset;
  const button = {};
  const form = { querySelector: (s) => s === '#captcha' ? { replaceChildren() {} } : button };
  const doc = {
    createElement: () => ({}),
    head: { append: (script) => script.onload() },
    defaultView: { turnstile: {
      render(el, opts) { callbacks = opts; return 'widget'; },
      reset(id) { reset = id; },
    } },
  };
  assert.equal(captcha(doc, form, '', ''), undefined);
  assert.equal(button.disabled, true);
  const widget = captcha(doc, form, 'public-key', '');
  callbacks.callback('expired');
  callbacks['expired-callback']();
  assert.equal(widget.ready(), false);
  callbacks.callback('valid');
  assert.equal(button.disabled, false);
  assert.equal(widget.take(), 'valid');
  assert.equal(widget.ready(), false);
  assert.equal(button.disabled, true);
  widget.reset();
  assert.equal(reset, 'widget');
});

