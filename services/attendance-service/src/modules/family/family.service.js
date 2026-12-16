'use strict';


/**
 * Logika bisnis modul "family" — Attendance & Session Service.
 * Aturan bisnis & transaksi: gunakan deps.db.withTenant(tenantId, async (client) => ...),
 * panggil repository dengan `client` yang sama, dan enqueueEvent(client, {...}) untuk event.
 * Validasi transisi status dengan assertTransition() dari @arkela/contracts.
 */
const { errors } = require('@arkela/common');
const { ROLES } = require('@arkela/contracts');
const repo = require('./family.repository');
const { encodeCursor, decodeCursor } = require('../monitor/monitor.service');

function idsFrom(value, keys) {
  if (Array.isArray(value)) return value.flatMap((item) => {
    if (typeof item === 'string') return [item];
    return keys.flatMap((key) => {
      const candidate = item?.[key];
      if (typeof candidate === 'string') return [candidate];
      if (Array.isArray(candidate)) return candidate.flatMap((child) => {
        if (typeof child === 'string') return [child];
        const nestedId = keys.map((nestedKey) => child?.[nestedKey]).find((nested) => typeof nested === 'string');
        return nestedId ? [nestedId] : [];
      });
      return [];
    });
  });
  if (!value || typeof value !== 'object') return [];
  const direct = keys.map((key) => value[key]).find((item) => Array.isArray(item)) || [];
  const single = keys.map((key) => value[key]).find((item) => typeof item === 'string');
  const nested = Array.isArray(value.items) ? idsFrom(value.items, keys) : [];
  return [...direct, ...(single ? [single] : []), ...nested];
}

async function internalMapping(deps, path, tenantId, requestId, label) {
  if (!deps.internal?.get) throw errors.forbidden(`Relasi ${label} belum dapat diverifikasi.`);
  try {
    return await deps.internal.get('masterdata', path, { tenantId, requestId });
  } catch (error) {
    if (['NOT_FOUND', 'ROUTE_NOT_FOUND', 'NOT_IMPLEMENTED'].includes(error.code) || error.status === 501) {
      throw errors.forbidden(`Relasi ${label} belum tersedia di Master Data.`);
    }
    throw error;
  }
}

async function resolveStudentIds(deps, { userId, roles, tenantId, requestId }) {
  if (roles.includes(ROLES.STUDENT)) {
    const mapping = await internalMapping(deps, `/internal/students/by-user/${userId}`, tenantId, requestId, 'akun siswa');
    const ids = idsFrom(mapping, ['student_ids', 'student_id', 'id']);
    if (!ids.length) throw errors.forbidden('Akun siswa tidak terhubung ke profil siswa.');
    return [...new Set(ids)];
  }
  const mapping = await internalMapping(deps, `/internal/families/by-parent-user/${userId}`, tenantId, requestId, 'keluarga akun orang tua');
  const familyEntries = Array.isArray(mapping) ? mapping : (mapping?.families || mapping?.items || [mapping]);
  const studentIds = idsFrom(mapping, ['student_ids', 'student_id']);
  for (const family of familyEntries) {
    studentIds.push(...idsFrom(family, ['student_ids', 'student_id']));
    studentIds.push(...idsFrom(family?.students, ['student_id', 'id']));
  }
  if (!studentIds.length) throw errors.forbidden('Daftar siswa keluarga belum dapat diverifikasi di Master Data.');
  return [...new Set(studentIds)];
}

async function listReports(deps, { tenantId, userId, roles, requestId, filters }) {
  const studentIds = await resolveStudentIds(deps, { userId, roles, tenantId, requestId });
  const cursor = decodeCursor(filters.cursor, ['submitted_at', 'session_id', 'student_id']);
  const rows = await deps.db.withTenant(tenantId, (client) => repo.listFamilyReports(client, {
    studentIds, from: filters.from, to: filters.to, cursor, limit: filters.limit + 1,
  }));
  const hasMore = rows.length > filters.limit;
  const items = rows.slice(0, filters.limit);
  let storage = deps.storage?.createSignedUrl ? deps.storage : null;
  if (!storage && deps.config?.storage) storage = require('../../integrations/storage').createStorage(deps.config.storage);
  if (!storage && items.some((item) => item.photo_keys?.length)) {
    throw errors.of('SERVICE_UNAVAILABLE', 'Object storage belum dikonfigurasi untuk signed URL.');
  }
  return {
    items: items.map(({ photo_keys: photoKeys, ...item }) => ({
      ...item, photo_urls: (photoKeys || []).map((key) => tenantSignedUrl(storage, key, tenantId)),
    })),
    next_cursor: hasMore && items.length ? encodeCursor({
      submitted_at: items[items.length - 1].submitted_at.toISOString(),
      session_id: items[items.length - 1].session_id,
      student_id: items[items.length - 1].student_id,
    }) : null,
  };
}

function tenantSignedUrl(storage, key, tenantId) {
  if (!key.startsWith(`tenants/${tenantId}/`)) throw errors.forbidden('Foto berada di luar tenant akun ini.');
  return storage.createSignedUrl(key, 900);
}

module.exports = { listReports, resolveStudentIds, idsFrom, tenantSignedUrl };
