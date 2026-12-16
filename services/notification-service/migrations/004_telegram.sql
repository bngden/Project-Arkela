ALTER TABLE outbound_messages DROP CONSTRAINT outbound_messages_channel_check;
ALTER TABLE outbound_messages ADD CONSTRAINT outbound_messages_channel_check
  CHECK (channel IN ('whatsapp','email','push','telegram'));
CREATE TABLE telegram_links (
  tenant_id uuid NOT NULL,
  family_id uuid NOT NULL,
  parent_user_id uuid NOT NULL,
  chat_id bigint NOT NULL CHECK (chat_id > 0),
  bot_id bigint NOT NULL,
  demo boolean NOT NULL DEFAULT false,
  PRIMARY KEY (tenant_id, family_id)
);
ALTER TABLE telegram_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE telegram_links FORCE ROW LEVEL SECURITY;
CREATE POLICY telegram_tenant ON telegram_links USING (
  tenant_id = NULLIF(current_setting('app.current_tenant', true),'')::uuid
  OR current_setting('app.bypass_rls',true)='on'
);
