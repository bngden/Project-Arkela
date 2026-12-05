-- =====================================================================
-- Payroll Service — skema domain (payroll_db)
-- Spesifikasi: task/09-payroll-service/01-database.md
-- Ekstensi yang dibutuhkan (dibuat superuser di infra/postgres/init): tidak ada
-- ATURAN: berkas ini sudah final untuk fondasi. Perubahan skema = berkas baru 003_*.sql.
-- =====================================================================
CREATE TABLE fee_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  contract_id uuid NOT NULL,                       -- ref CRM & Contract
  tutor_fee_per_session bigint NOT NULL CHECK (tutor_fee_per_session >= 0),
  transport_fee bigint NOT NULL DEFAULT 0,
  transport_billing varchar(20) NOT NULL,
  mode varchar(20) NOT NULL,
  effective_from timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX fee_snapshots_lookup_idx ON fee_snapshots (tenant_id, contract_id, effective_from DESC);

CREATE TABLE payroll_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  period_start date NOT NULL,
  period_end date NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'transferred')),
  closed_at timestamptz,
  approved_by uuid,
  approved_at timestamptz,
  UNIQUE (tenant_id, period_start),
  CHECK (period_end >= period_start)
);

CREATE TABLE payrolls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  period_id uuid NOT NULL REFERENCES payroll_periods (id),
  tutor_id uuid NOT NULL,                          -- ref Master Data
  status varchar(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'transferred')),
  total_sessions integer NOT NULL DEFAULT 0,
  base_amount bigint NOT NULL DEFAULT 0,
  transport_amount bigint NOT NULL DEFAULT 0,
  bonus_amount bigint NOT NULL DEFAULT 0,
  deduction_amount bigint NOT NULL DEFAULT 0,
  total_amount bigint NOT NULL DEFAULT 0,
  slip_pdf_key text,
  transferred_at timestamptz,
  UNIQUE (period_id, tutor_id)
);

CREATE TABLE payroll_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  tutor_id uuid NOT NULL,
  session_id uuid NOT NULL UNIQUE,                 -- ref Scheduling/Attendance
  contract_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  payroll_id uuid REFERENCES payrolls (id),
  session_starts_at timestamptz NOT NULL,
  duration_min smallint NOT NULL,
  fee_amount bigint NOT NULL CHECK (fee_amount >= 0),
  transport_amount bigint NOT NULL DEFAULT 0,
  status varchar(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'on_hold', 'included')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payroll_items_pending_idx ON payroll_items (tenant_id, tutor_id, status);

CREATE TABLE payroll_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  payroll_id uuid NOT NULL REFERENCES payrolls (id),
  type varchar(10) NOT NULL CHECK (type IN ('bonus', 'deduction')),
  amount bigint NOT NULL CHECK (amount > 0),
  reason text NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- Row-Level Security: lapisan pertahanan kedua isolasi tenant (SRS Bab 3.3).
-- Aktif melalui db.withTenant(); db.withSystem() hanya untuk job/relay.
-- ---------------------------------------------------------------------
ALTER TABLE fee_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE fee_snapshots FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON fee_snapshots
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE payroll_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_periods FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON payroll_periods
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE payrolls ENABLE ROW LEVEL SECURITY;
ALTER TABLE payrolls FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON payrolls
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE payroll_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_items FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON payroll_items
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE payroll_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_adjustments FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON payroll_adjustments
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');
