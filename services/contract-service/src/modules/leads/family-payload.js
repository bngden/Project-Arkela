'use strict';

/**
 * Body POST /internal/families-with-students (MDS-27) dari sebuah prospek.
 * Field opsional yang kosong tidak dikirim karena Master Data menolak nilai null.
 */
function familyPayload(lead) {
  // Nama siswa opsional di prospek tetapi wajib di Master Data; nama sementara bisa diubah lewat data siswa.
  const student = { full_name: lead.student_name || `Anak ${lead.parent_name}`.slice(0, 120) };
  if (lead.level_text && lead.level_text.length <= 20) student.grade = lead.level_text;
  return {
    lead_id: lead.id,
    name: lead.parent_name,
    primary_phone: lead.phone,
    ...(lead.email && { email: lead.email }),
    ...(lead.source && { lead_source: lead.source }),
    students: [student],
  };
}

module.exports = { familyPayload };
