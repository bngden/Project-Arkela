-- =====================================================================
-- Billing & Payment Service — skema domain (billing_db)
-- Spesifikasi: task/08-billing-service/01-database.md
-- Ekstensi yang dibutuhkan (dibuat superuser di infra/postgres/init): tidak ada
-- ATURAN: berkas ini sudah final untuk fondasi. Perubahan skema = berkas baru 003_*.sql.
-- =====================================================================
CREATE TABLE billing_contracts (
  contract_id uuid PRIMARY KEY,                    -- read model dari event contract.*
  tenant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  branch_code varchar(10) NOT NULL,
  family_id uuid NOT NULL,
  student_ids uuid[] NOT NULL,
  mode varchar(20) NOT NULL,
  is_trial boolean NOT NULL DEFAULT false,
  price_per_session bigint NOT NULL,
  transport_fee bigint NOT NULL DEFAULT 0,
  transport_billing varchar(20) NOT NULL,
  registration_fee bigint NOT NULL DEFAULT 0,
  quota_total smallint NOT NULL,
  status varchar(20) NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE document_sequences (
  tenant_id uuid NOT NULL,
  kind varchar(5) NOT NULL CHECK (kind IN ('INV', 'KW')),
  branch_code varchar(10) NOT NULL,
  yyyymm char(6) NOT NULL,
  last_number integer NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, kind, branch_code, yyyymm)
);

CREATE TABLE invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  number varchar(40),                              -- terisi saat issued
  family_id uuid NOT NULL,                         -- ref Master Data
  contract_id uuid,                                -- ref CRM & Contract
  trigger varchar(20) NOT NULL CHECK (trigger IN ('registration', 'quota_critical', 'monthly', 'manual')),
  status varchar(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued', 'partially_paid', 'paid', 'overdue', 'void')),
  issue_date date,
  due_date date,
  subtotal bigint NOT NULL DEFAULT 0,
  discount_total bigint NOT NULL DEFAULT 0,
  total bigint NOT NULL DEFAULT 0 CHECK (total >= 0),
  paid_total bigint NOT NULL DEFAULT 0 CHECK (paid_total >= 0),
  quota_sessions smallint NOT NULL DEFAULT 0,      -- kuota yang dikredit saat lunas
  pay_token_hash text UNIQUE,
  pdf_key text,
  void_reason text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, number)
);
CREATE INDEX invoices_family_idx ON invoices (tenant_id, family_id, status);
CREATE INDEX invoices_due_idx ON invoices (tenant_id, status, due_date);

CREATE TABLE invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  invoice_id uuid NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  type varchar(20) NOT NULL CHECK (type IN ('package', 'registration', 'transport', 'module', 'penalty', 'discount', 'other')),
  description varchar(200) NOT NULL,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price bigint NOT NULL,
  amount bigint NOT NULL                           -- negatif untuk diskon
);

CREATE TABLE payment_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  invoice_id uuid NOT NULL REFERENCES invoices (id),
  provider varchar(20) NOT NULL DEFAULT 'midtrans',
  order_id varchar(64) NOT NULL UNIQUE,
  gross_amount bigint NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'settlement', 'capture', 'expire', 'cancel', 'deny', 'failure')),
  snap_token text,
  redirect_url text,
  last_notification jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  invoice_id uuid NOT NULL REFERENCES invoices (id),
  method varchar(20) NOT NULL CHECK (method IN ('manual_transfer', 'midtrans')),
  amount bigint NOT NULL CHECK (amount > 0),
  paid_at timestamptz NOT NULL,
  bank_name varchar(60),
  proof_key text,
  payment_transaction_id uuid UNIQUE REFERENCES payment_transactions (id),
  verified_by uuid,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  payment_id uuid NOT NULL UNIQUE REFERENCES payments (id),
  number varchar(40) NOT NULL,
  pdf_key text,
  issued_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, number)
);

CREATE TABLE quota_ledgers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  contract_id uuid NOT NULL,
  student_id uuid NOT NULL,
  delta smallint NOT NULL CHECK (delta <> 0),
  balance_after smallint NOT NULL,
  reason varchar(20) NOT NULL CHECK (reason IN ('purchase', 'session', 'cancel_penalty', 'adjustment', 'migration', 'refund', 'dispute_reversal')),
  ref_type varchar(20) NOT NULL CHECK (ref_type IN ('invoice', 'session', 'manual', 'import')),
  ref_id uuid NOT NULL,
  note text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX quota_ledgers_owner_idx ON quota_ledgers (tenant_id, contract_id, student_id, created_at);
-- Satu sesi hanya memotong kuota satu siswa sekali per alasan (pertahanan idempotensi tambahan).
CREATE UNIQUE INDEX quota_ledgers_session_once_uq ON quota_ledgers (ref_id, student_id, reason) WHERE ref_type = 'session';

CREATE TABLE quota_balances (
  contract_id uuid NOT NULL,
  student_id uuid NOT NULL,
  tenant_id uuid NOT NULL,
  balance smallint NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (contract_id, student_id)
);

-- Log mentah webhook tidak memakai RLS (tenant belum diketahui saat diterima).
CREATE TABLE webhook_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider varchar(20) NOT NULL,
  headers jsonb NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL,
  signature_valid boolean,
  processed_at timestamptz,
  error text,
  received_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- Row-Level Security: lapisan pertahanan kedua isolasi tenant (SRS Bab 3.3).
-- Aktif melalui db.withTenant(); db.withSystem() hanya untuk job/relay.
-- ---------------------------------------------------------------------
ALTER TABLE billing_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing_contracts FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON billing_contracts
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE document_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_sequences FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON document_sequences
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON invoices
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_items FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON invoice_items
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON payments
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_transactions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON payment_transactions
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE receipts FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON receipts
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE quota_ledgers ENABLE ROW LEVEL SECURITY;
ALTER TABLE quota_ledgers FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON quota_ledgers
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE quota_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE quota_balances FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON quota_balances
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');
