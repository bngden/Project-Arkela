-- Satu nomor orang tua bisa menerima laporan untuk beberapa anak dalam satu sesi.
ALTER TABLE notifications ADD COLUMN source_event_id uuid, ADD COLUMN student_id uuid;
CREATE UNIQUE INDEX notifications_event_once ON notifications(source_event_id,user_id,code,student_id) NULLS NOT DISTINCT WHERE source_event_id IS NOT NULL;
ALTER TABLE outbound_messages ADD COLUMN student_id uuid;
DO $$
DECLARE old_key text;
BEGIN
SELECT conname INTO STRICT old_key FROM pg_constraint WHERE conrelid='outbound_messages'::regclass AND contype='u' AND pg_get_constraintdef(oid) LIKE '%(source_event_id, recipient, notification_code)';
EXECUTE format('ALTER TABLE outbound_messages DROP CONSTRAINT %I',old_key);
END $$;
CREATE UNIQUE INDEX outbound_event_once ON outbound_messages(source_event_id,recipient,notification_code,student_id) NULLS NOT DISTINCT;
