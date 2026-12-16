'use strict';

const { errors } = require('@arkela/common');
exports.approved =
  ({ internal }) =>
  async ({ tenant_id: t, event_id: id, data }, { client: c }) => {
    if (data.tutor_ids.length !== data.payroll_ids.length) throw errors.badRequest('Daftar penerima slip tidak cocok');
    for (const [i, tutor] of data.tutor_ids.entries()) {
      const {
        rows: [link],
      } = await c.query("SELECT * FROM telegram_links WHERE tenant_id=$1 AND subject_type='tutor' AND subject_id=$2", [t, tutor]);
      const profile =
        link?.demo && process.env.NODE_ENV !== 'production'
          ? { user_id: link.user_id }
          : await internal.get('masterdata', '/internal/tutors/' + tutor, { tenantId: t });
      if (!profile?.user_id) continue;
      const text = 'Slip honor Anda sudah disetujui. Periksa rincian sesi dan total honor di slip.';
      await c.query(
        "INSERT INTO notifications(tenant_id,user_id,code,title,body,source_event_id) VALUES($1,$2,'N-13','Slip honor', $3,$4) ON CONFLICT DO NOTHING",
        [t, profile.user_id, text, id],
      );
      if (link?.user_id !== profile.user_id) continue;
      const variables = { tutor_id: tutor, document_id: data.payroll_ids[i], text, bot_id: String(link.bot_id) };
      await c.query(
        "INSERT INTO outbound_messages(tenant_id,notification_code,channel,recipient,recipient_user_id,variables,source_event_id) VALUES($1,'N-13','telegram',$2,$3,$4,$5) ON CONFLICT DO NOTHING",
        [t, link.chat_id, profile.user_id, JSON.stringify(variables), id],
      );
    }
  };
