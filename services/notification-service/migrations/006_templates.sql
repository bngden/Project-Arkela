INSERT INTO message_templates(tenant_id,code,channel,category,language,body,is_active) VALUES
(NULL,'N-01','whatsapp','authentication','id','Kode OTP Arkela: {{code}}. Berlaku sampai {{expires_at}}.',true),
(NULL,'N-02','whatsapp','utility','id','Tentor telah tiba di lokasi sesi.',true),
(NULL,'N-03','whatsapp','utility','id','Laporan sesi {{session_id}} telah tersedia.',true),
(NULL,'N-04','whatsapp','utility','id','Siswa dilaporkan tidak hadir pada sesi {{session_id}}.',true),
(NULL,'N-05','whatsapp','utility','id','Pengingat sesi besok pukul {{starts_at}}.',true),
(NULL,'N-06','whatsapp','utility','id','Invoice {{number}} sebesar Rp{{total}} telah diterbitkan.',true),
(NULL,'N-07','whatsapp','utility','id','Invoice {{number}} telah terlambat {{days_overdue}} hari.',true),
(NULL,'N-08','whatsapp','utility','id','Pembayaran invoice {{number}} telah diterima.',true),
(NULL,'N-09','push','utility','id','Lowongan pekerjaan baru tersedia.',true),
(NULL,'N-10','push','utility','id','Status lamaran pekerjaan telah diperbarui.',true),
(NULL,'N-11','whatsapp','utility','id','Jadwal sesi telah berubah.',true),
(NULL,'N-12','whatsapp','utility','id','Sesi telah dibatalkan.',true),
(NULL,'N-13','whatsapp','utility','id','Slip gaji periode {{period_id}} telah tersedia.',true),
(NULL,'N-14','whatsapp','utility','id','OTP penautan akun Arkela: {{code}}.',true),
(NULL,'N-15','email','utility','id','Aktivasi dan masuk ke akun Arkela.',true),
(NULL,'N-16','email','utility','id','Undangan aktivasi tenant Arkela.',true)
ON CONFLICT (tenant_id,code,channel) DO UPDATE SET body=excluded.body,is_active=excluded.is_active;
