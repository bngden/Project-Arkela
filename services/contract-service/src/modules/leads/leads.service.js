'use strict';


/**
 * Logika bisnis modul "leads" — CRM & Contract Service.
 * Aturan bisnis & transaksi: gunakan deps.db.withTenant(tenantId, async (client) => ...),
 * panggil repository dengan `client` yang sama, dan enqueueEvent(client, {...}) untuk event.
 * Validasi transisi status dengan assertTransition() dari @arkela/contracts.
 */
const { EVENTS, assertTransition } = require('@arkela/contracts');
const { AppError, errors, uuidv7, enqueueEvent } = require('@arkela/common');
const repo = require('./leads.repository');

function normalizePhone(value) {
  const digits = value.replace(/\D/g, '');
  return digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
}

function requireTenant(tenantId) {
  if (!tenantId) throw errors.badRequest('Konteks tenant tidak ditemukan.');
}

async function verifyCaptcha(token) {
  const verifyUrl = process.env.CAPTCHA_VERIFY_URL;
  const secret = process.env.CAPTCHA_SECRET_KEY;
  if (!verifyUrl || !secret) throw new AppError('SERVICE_UNAVAILABLE', 'Verifikasi CAPTCHA belum dikonfigurasi.');
  try {
    const response = await fetch(verifyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ secret, response: token }),
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error(`CAPTCHA verifier returned ${response.status}`);
    const result = await response.json();
    if (result.success !== true) throw errors.badRequest('Verifikasi CAPTCHA gagal.');
  } catch (err) {
    if (err.code === 'BAD_REQUEST') throw err;
    throw new AppError('SERVICE_UNAVAILABLE', 'Layanan verifikasi CAPTCHA tidak tersedia.');
  }
}

function encodeCursor(lead) {
  return Buffer.from(JSON.stringify({ created_at: lead.created_at, id: lead.id })).toString('base64url');
}

function decodeCursor(value) {
  if (!value) return null;
  try {
    const decoded = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    if (!decoded || typeof decoded.created_at !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(decoded.id)) throw new Error('cursor');
    if (Number.isNaN(Date.parse(decoded.created_at))) throw new Error('cursor');
    return decoded;
  } catch {
    throw errors.badRequest('Cursor prospek tidak valid.');
  }
}

async function createLead(deps, { tenantId, input, source, createdBy, captchaToken }) {
  requireTenant(tenantId);
  if (source === 'website') await verifyCaptcha(captchaToken);
  const phone = normalizePhone(input.phone);
  return deps.db.withTenant(tenantId, async (client) => {
    await repo.lockPhone(client, tenantId, phone);
    const existing = await repo.findLeadByPhone(client, phone);
    if (existing) throw errors.conflict('Prospek dengan nomor WhatsApp ini sudah terdaftar.', { lead_id: existing.id });
    const lead = await repo.insertLead(client, {
      ...input, id: uuidv7(), tenant_id: tenantId, phone, source,
    });
    await repo.insertActivity(client, { id: uuidv7(), leadId: lead.id, type: 'note', note: 'Prospek dibuat.', createdBy });
    return lead;
  });
}

async function listLeads(deps, { tenantId, filters, branchIds }) {
  requireTenant(tenantId);
  const cursor = decodeCursor(filters.cursor);
  return deps.db.withTenant(tenantId, async (client) => {
    const rows = await repo.listLeads(client, {
      branchId: filters.branch_id, source: filters.source, status: filters.status,
      branchIds, cursor, limit: filters.limit,
    });
    const hasMore = rows.length > filters.limit;
    const items = hasMore ? rows.slice(0, filters.limit) : rows;
    return { items, next_cursor: hasMore ? encodeCursor(items[items.length - 1]) : null };
  });
}

async function updateLead(deps, { tenantId, requestId, id, input, changedBy, branchIds }) {
  requireTenant(tenantId);
  return deps.db.withTenant(tenantId, async (client) => {
    const current = await repo.getLead(client, id, { forUpdate: true });
    if (!current) throw errors.notFound('Prospek');
    if (branchIds && !branchIds.includes(current.branch_id)) {
      throw errors.forbidden('Prospek berada di luar cakupan cabang Anda.');
    }

    const changes = { ...input };
    if (changes.status && changes.status !== current.status) assertTransition('lead', current.status, changes.status);
    else if (changes.status === current.status) delete changes.status;
    if (changes.status === 'lost' && !changes.lost_reason && !current.lost_reason) {
      throw errors.validation({ lost_reason: 'Wajib diisi saat prospek berstatus lost.' });
    }

    let conversion = null;
    if (changes.status === 'converted') {
      const result = await deps.internal.post('masterdata', '/internal/families-with-students', {
        lead_id: current.id,
        parent_name: current.parent_name,
        phone: current.phone,
        email: current.email,
        branch_id: current.branch_id,
        student_name: current.student_name,
        level_text: current.level_text,
        subjects_text: current.subjects_text,
      }, { tenantId, requestId });
      const family = result.family || result;
      const familyId = family.family_id || family.id;
      const studentIds = result.student_ids || (result.students || []).map((student) => student.student_id || student.id);
      if (!familyId || !Array.isArray(studentIds)) throw new AppError('SERVICE_UNAVAILABLE', 'Respons konversi keluarga dari Master Data tidak valid.');
      changes.family_id = familyId;
      conversion = { family_id: familyId, student_ids: studentIds };
    }

    if (changes.status === 'lost' && !changes.lost_reason) changes.lost_reason = current.lost_reason;
    if (Object.keys(changes).length === 0) return current;
    const updated = await repo.updateLead(client, id, changes);
    if (changes.status) {
      await repo.insertActivity(client, {
        id: uuidv7(), leadId: id, type: 'status_change', note: `${current.status} -> ${changes.status}`, createdBy: changedBy,
      });
    }
    if (Object.prototype.hasOwnProperty.call(changes, 'notes')) {
      await repo.insertActivity(client, { id: uuidv7(), leadId: id, type: 'note', note: changes.notes, createdBy: changedBy });
    }
    if (conversion) {
      await enqueueEvent(client, {
        producer: 'contract', type: EVENTS.LEAD_CONVERTED, tenantId, requestId,
        data: { lead_id: id, family_id: conversion.family_id, student_ids: conversion.student_ids },
      });
      updated.draft_contract = {
        branch_id: updated.branch_id,
        family_id: conversion.family_id,
        student_ids: conversion.student_ids,
        parent_name: updated.parent_name,
        phone: updated.phone,
        email: updated.email,
        student_name: updated.student_name,
        level_text: updated.level_text,
        subjects_text: updated.subjects_text,
      };
    }
    return updated;
  });
}

module.exports = { normalizePhone, createLead, listLeads, updateLead };
