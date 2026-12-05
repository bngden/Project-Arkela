-- =====================================================================
-- CRM & Contract Service — skema domain (contract_db)
-- Spesifikasi: task/05-contract-service/01-database.md
-- Ekstensi yang dibutuhkan (dibuat superuser di infra/postgres/init): tidak ada
-- ATURAN: berkas ini sudah final untuk fondasi. Perubahan skema = berkas baru 003_*.sql.
-- =====================================================================
CREATE TABLE leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  branch_id uuid,                                  -- ref Tenant & Subscription
  parent_name varchar(120) NOT NULL,
  phone varchar(20) NOT NULL,
  email varchar(160),
  student_name varchar(120),
  level_text varchar(60),
  subjects_text varchar(200),
  source varchar(20) NOT NULL CHECK (source IN ('website', 'instagram', 'facebook_ads', 'referral', 'walk_in', 'other')),
  status varchar(20) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'trial', 'negotiation', 'converted', 'lost')),
  lost_reason text,
  family_id uuid,                                  -- ref Master Data (terisi saat converted)
  notes text,
  last_status_changed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'lost' OR lost_reason IS NOT NULL)
);
CREATE INDEX leads_phone_idx ON leads (tenant_id, phone);
CREATE INDEX leads_board_idx ON leads (tenant_id, status, last_status_changed_at);

CREATE TABLE lead_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  lead_id uuid NOT NULL REFERENCES leads (id) ON DELETE CASCADE,
  type varchar(20) NOT NULL CHECK (type IN ('note', 'call', 'whatsapp', 'status_change', 'trial')),
  note text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE contracts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  branch_id uuid NOT NULL,                         -- ref Tenant & Subscription
  code varchar(20) NOT NULL,                       -- {KODE_CABANG}-{YYMM}-{urut 4}
  lead_id uuid REFERENCES leads (id),
  family_id uuid NOT NULL,                         -- ref Master Data
  package_id uuid NOT NULL,                        -- ref Master Data
  tutor_id uuid,                                   -- ref Master Data; NULL saat open
  is_trial boolean NOT NULL DEFAULT false,
  mode varchar(20) NOT NULL CHECK (mode IN ('home_visit', 'branch', 'online')),
  family_address_id uuid,
  room_id uuid,
  meeting_url text,
  session_duration_min smallint NOT NULL CHECK (session_duration_min > 0),
  price_per_session bigint NOT NULL CHECK (price_per_session >= 0),       -- snapshot
  tutor_fee_per_session bigint NOT NULL CHECK (tutor_fee_per_session >= 0), -- snapshot
  transport_fee bigint NOT NULL DEFAULT 0 CHECK (transport_fee >= 0),
  transport_billing varchar(20) NOT NULL CHECK (transport_billing IN ('charge_parent', 'pay_tutor', 'both', 'none')),
  registration_fee bigint NOT NULL DEFAULT 0,
  quota_total smallint NOT NULL CHECK (quota_total >= 0),
  schedule_type varchar(10) NOT NULL CHECK (schedule_type IN ('fixed', 'tentative')),
  schedule jsonb NOT NULL DEFAULT '[]',            -- [{weekday, start_time, end_time}]
  schedule_preference text,
  status varchar(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'tentative', 'active', 'paused', 'completed', 'cancelled')),
  start_date date NOT NULL,
  end_date date,
  custom_price_reason text,
  cancel_reason text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code),
  CHECK (mode <> 'online' OR transport_fee = 0),
  CHECK (mode <> 'online' OR meeting_url IS NOT NULL),
  CHECK (mode <> 'branch' OR room_id IS NOT NULL),
  CHECK (mode <> 'home_visit' OR family_address_id IS NOT NULL)
);
CREATE INDEX contracts_status_idx ON contracts (tenant_id, status);
CREATE INDEX contracts_family_idx ON contracts (tenant_id, family_id);

CREATE TABLE contract_students (
  contract_id uuid NOT NULL REFERENCES contracts (id) ON DELETE CASCADE,
  student_id uuid NOT NULL,                        -- ref Master Data
  tenant_id uuid NOT NULL,
  PRIMARY KEY (contract_id, student_id)
);

CREATE TABLE contract_subjects (
  contract_id uuid NOT NULL REFERENCES contracts (id) ON DELETE CASCADE,
  subject_id uuid NOT NULL,                        -- ref Master Data
  tenant_id uuid NOT NULL,
  PRIMARY KEY (contract_id, subject_id)
);

CREATE TABLE trial_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  contract_id uuid NOT NULL UNIQUE REFERENCES contracts (id),
  initial_ability smallint NOT NULL CHECK (initial_ability BETWEEN 1 AND 5),
  main_needs text,
  recommended_package_id uuid,
  recommended_frequency smallint,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE contract_status_histories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  contract_id uuid NOT NULL REFERENCES contracts (id) ON DELETE CASCADE,
  from_status varchar(20),
  to_status varchar(20) NOT NULL,
  reason text,
  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE contract_code_sequences (
  tenant_id uuid NOT NULL,
  branch_code varchar(10) NOT NULL,
  yymm char(4) NOT NULL,
  last_number integer NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, branch_code, yymm)
);

-- ---------------------------------------------------------------------
-- Row-Level Security: lapisan pertahanan kedua isolasi tenant (SRS Bab 3.3).
-- Aktif melalui db.withTenant(); db.withSystem() hanya untuk job/relay.
-- ---------------------------------------------------------------------
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON leads
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE lead_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE lead_activities FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON lead_activities
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE trial_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE trial_evaluations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON trial_evaluations
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE contracts FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON contracts
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE contract_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE contract_students FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON contract_students
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE contract_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE contract_subjects FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON contract_subjects
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE contract_status_histories ENABLE ROW LEVEL SECURITY;
ALTER TABLE contract_status_histories FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON contract_status_histories
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE contract_code_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE contract_code_sequences FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON contract_code_sequences
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');
