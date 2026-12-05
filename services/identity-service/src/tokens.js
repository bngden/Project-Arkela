'use strict';

const { ROLES, TOKEN_TYPES, SERVICE_SCOPES, SERVICE_KEYS } = require('@arkela/contracts');
const { signJwt, uuidv7, randomToken, sha256 } = require('@arkela/common');

const ACCESS_TTL_SEC = 15 * 60;
const SERVICE_TTL_SEC = 5 * 60;
const HOUR = 3600 * 1000;

/** Masa berlaku sesi (refresh token) per peran — SRS Tabel 3.2; Owner/Admin = asumsi 7 hari. */
function sessionTtlMs(roles) {
  if (roles.includes(ROLES.SUPER_ADMIN)) return 8 * HOUR;
  if (roles.some((r) => [ROLES.TUTOR, ROLES.PARENT, ROLES.STUDENT].includes(r))) return 30 * 24 * HOUR;
  return 7 * 24 * HOUR;
}

function createTokenIssuer({ keys, config }) {
  const base = { privateKey: keys.privateKey, kid: keys.kid, issuer: config.jwt.issuer, audience: config.jwt.audience };

  function accessToken(user) {
    return signJwt(
      { sub: user.id, tid: user.tenant_id, roles: user.roles, perms: user.perms, bids: user.branch_ids, tv: user.token_version, jti: uuidv7(), typ: TOKEN_TYPES.USER },
      { ...base, expiresInSec: ACCESS_TTL_SEC },
    );
  }

  /** Menerbitkan access + refresh token dan menyimpan hash refresh token. */
  async function issueUserTokens(client, user, { familyId = uuidv7(), deviceLabel = null } = {}) {
    const refresh = randomToken(32);
    const id = uuidv7();
    const expiresAt = new Date(Date.now() + sessionTtlMs(user.roles));
    await client.query(
      `INSERT INTO refresh_tokens (id, user_id, token_hash, family_id, device_label, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, user.id, sha256(refresh), familyId, deviceLabel, expiresAt],
    );
    return {
      id,
      response: {
        access_token: accessToken(user),
        token_type: 'Bearer',
        expires_in: ACCESS_TTL_SEC,
        refresh_token: refresh,
        refresh_expires_at: expiresAt.toISOString(),
        user: { id: user.id, tenant_id: user.tenant_id, full_name: user.full_name, roles: user.roles, perms: user.perms, branch_ids: user.branch_ids },
      },
    };
  }

  function serviceToken(clientId) {
    const scope = clientId === 'gateway'
      ? [SERVICE_SCOPES.TENANT_RESOLVE]
      : [SERVICE_SCOPES.INTERNAL, SERVICE_SCOPES.REPORTS_READ];
    return {
      access_token: signJwt({ sub: clientId, typ: TOKEN_TYPES.SERVICE, scope: scope.join(' '), jti: uuidv7() }, { ...base, expiresInSec: SERVICE_TTL_SEC }),
      token_type: 'Bearer',
      expires_in: SERVICE_TTL_SEC,
      scope: scope.join(' '),
    };
  }

  return { issueUserTokens, serviceToken, KNOWN_CLIENTS: [...SERVICE_KEYS, 'gateway'] };
}

module.exports = { createTokenIssuer, sessionTtlMs, ACCESS_TTL_SEC };
