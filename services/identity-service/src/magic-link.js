'use strict';

const { EVENTS } = require('@arkela/contracts');
const { enqueueEvent, uuidv7, randomToken, sha256, env } = require('@arkela/common');

const MAGIC_LINK_TTL_MS = 24 * 3600 * 1000; // berlaku 24 jam

/**
 * Membuat token magic link (hanya hash yang disimpan) dan menerbitkan auth.magic_link_issued
 * dalam transaksi yang sama. Event hanya diterbitkan bila pengguna punya nomor WhatsApp
 * (skema event mewajibkan phone). Mengembalikan { expiresAt, notified }.
 */
async function issueMagicLink(client, { user, tenantId, requestId }) {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + MAGIC_LINK_TTL_MS);
  await client.query(
    'INSERT INTO magic_link_tokens (id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)',
    [uuidv7(), user.id, sha256(token), expiresAt],
  );
  const notified = Boolean(user.phone);
  if (notified) {
    const base = env('MAGIC_LINK_BASE_URL', 'https://app.arkela.id');
    await enqueueEvent(client, {
      producer: 'identity',
      type: EVENTS.AUTH_MAGIC_LINK_ISSUED,
      tenantId,
      requestId,
      data: { user_id: user.id, phone: user.phone, url: `${base}/auth/magic-link?token=${token}`, expires_at: expiresAt.toISOString() },
    });
  }
  return { expiresAt, notified };
}

module.exports = { issueMagicLink, MAGIC_LINK_TTL_MS };
