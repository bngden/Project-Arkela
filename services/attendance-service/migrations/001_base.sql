-- =====================================================================
-- Tabel teknis standar (SAMA untuk semua service, dibuat oleh fondasi).
-- Dipakai oleh @arkela/common: outbox, konsumen idempoten, Idempotency-Key.
-- JANGAN diubah di service; perubahan dilakukan serentak lewat fondasi.
-- =====================================================================
CREATE TABLE IF NOT EXISTS outbox_events (
  id uuid PRIMARY KEY,                             -- = event_id
  tenant_id uuid,
  type varchar(60) NOT NULL,
  payload jsonb NOT NULL,                          -- amplop event lengkap
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);
CREATE INDEX IF NOT EXISTS outbox_events_unpublished_idx ON outbox_events (created_at) WHERE published_at IS NULL;

CREATE TABLE IF NOT EXISTS processed_events (
  event_id uuid PRIMARY KEY,
  type varchar(60) NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  tenant_id uuid NOT NULL,
  key varchar(100) NOT NULL,
  request_hash char(64) NOT NULL,
  status_code integer,
  response_body jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, key)
);
CREATE INDEX IF NOT EXISTS idempotency_keys_created_idx ON idempotency_keys (created_at);
