'use strict';

const { EVENTS } = require('@arkela/contracts');

async function insertOutbox(c, tenantId, eventId, code, channel, recipient, variables, priority = 5) {
  if (!recipient) return;
  await c.query(
    `INSERT INTO outbound_messages(tenant_id,notification_code,channel,recipient,template_code,variables,priority,source_event_id)
     VALUES($1,$2,$3,$4,$2,$5,$6,$7)
     ON CONFLICT DO NOTHING`,
    [tenantId, code, channel, recipient, JSON.stringify(variables), priority, eventId],
  );
}

module.exports = ({ internal }) => ({
  [EVENTS.AUTH_OTP_REQUESTED]: async ({ tenant_id: tenantId, event_id: eventId, data }, { client }) => {
    await insertOutbox(client, tenantId, eventId, 'N-01', 'whatsapp', data.phone, data, 1);
  },
  [EVENTS.AUTH_MAGIC_LINK_ISSUED]: async ({ tenant_id: tenantId, event_id: eventId, data }, { client }) => {
    await insertOutbox(client, tenantId, eventId, 'N-14', 'whatsapp', data.phone, data, 1);
  },
  [EVENTS.TENANT_CREATED]: async ({ tenant_id: tenantId, event_id: eventId, data }, { client }) => {
    await insertOutbox(client, tenantId, eventId, 'N-16', 'email', data.owner_email, data, 2);
    await insertOutbox(client, tenantId, eventId, 'N-16', 'whatsapp', data.owner_phone, data, 2);
  },
  [EVENTS.JOB_ORDER_OPENED]: async ({ tenant_id: tenantId, event_id: eventId, data }, { client }) => {
    for (const tutorId of data.eligible_tutor_ids || []) {
      await client.query(
        `INSERT INTO notifications(tenant_id,user_id,code,title,body,source_event_id)
         VALUES($1,$2,'N-09','Lowongan tersedia','Lowongan baru tersedia untuk Anda.',$3)
         ON CONFLICT DO NOTHING`,
        [tenantId, tutorId, eventId],
      );
    }
  },
  [EVENTS.JOB_ORDER_FILLED]: async ({ tenant_id: tenantId, event_id: eventId, data }, { client }) => {
    await client.query(
      `INSERT INTO notifications(tenant_id,user_id,code,title,body,source_event_id)
       VALUES($1,$2,'N-10','Lamaran diperbarui','Status lamaran Anda telah diperbarui.',$3)
       ON CONFLICT DO NOTHING`,
      [tenantId, data.tutor_id, eventId],
    );
  },
  [EVENTS.SCHEDULE_CONFIRMED]: async ({ tenant_id: tenantId, event_id: eventId, data }, { client }) => {
    const notification = await client.query(
      `INSERT INTO notifications(tenant_id,user_id,code,title,body,source_event_id)
       VALUES($1,$2,'N-05','Jadwal dikonfirmasi','Jadwal pertama telah dikonfirmasi.',$3)
       ON CONFLICT DO NOTHING RETURNING id`,
      [tenantId, data.tutor_id, eventId],
    );
    if (notification.rows.length) void internal;
  },
  [EVENTS.SESSION_RESCHEDULED]: async ({ tenant_id: tenantId, event_id: eventId, data }, { client }) => {
    let familyId = null;
    try {
      if (internal) familyId = (await internal.get('contract', '/internal/contracts/' + data.contract_id, { tenantId })).family_id;
    } catch {
      // Kontrak atau kontak lintas layanan mungkin belum tersedia.
    }
    if (!familyId) return;
    let userId = null;
    try {
      userId = (await internal.get('masterdata', '/internal/families/' + familyId + '/contacts', { tenantId })).parent_user_id;
    } catch {
      // Kontak keluarga tidak tersedia pada saat event diproses.
    }
    if (!userId) return;
    await client.query(
      `INSERT INTO notifications(tenant_id,user_id,code,title,body,source_event_id)
       VALUES($1,$2,'N-11','Jadwal berubah','Waktu sesi telah dijadwalkan ulang.',$3)
       ON CONFLICT DO NOTHING`,
      [tenantId, userId, eventId],
    );
  },
  [EVENTS.SESSION_CANCELLED]: async ({ tenant_id: tenantId, event_id: eventId, data }, { client }) => {
    let familyId = null;
    try {
      if (internal) familyId = (await internal.get('contract', '/internal/contracts/' + data.contract_id, { tenantId })).family_id;
    } catch {
      // Kontrak lintas layanan mungkin belum tersedia.
    }
    if (!familyId) return;
    let userId = null;
    try {
      userId = (await internal.get('masterdata', '/internal/families/' + familyId + '/contacts', { tenantId })).parent_user_id;
    } catch {
      // Kontak keluarga tidak tersedia pada saat event diproses.
    }
    if (!userId) return;
    await client.query(
      `INSERT INTO notifications(tenant_id,user_id,code,title,body,source_event_id)
       VALUES($1,$2,'N-12','Sesi dibatalkan','Sesi telah dibatalkan.',$3)
       ON CONFLICT DO NOTHING`,
      [tenantId, userId, eventId],
    );
  },
  [EVENTS.QUOTA_CRITICAL]: async ({ tenant_id: tenantId, event_id: eventId, data }, { client }) => {
    await client.query(
      `INSERT INTO notifications(tenant_id,user_id,code,title,body,source_event_id)
       SELECT $1,$2,'N-06','Kuota kritis','Saldo kuota siswa mendekati batas.',$3
       WHERE false`,
      [tenantId, data.student_id, eventId],
    );
  },
});
