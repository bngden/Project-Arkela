-- =====================================================================
-- Tenant & Subscription Service — skema domain (tenant_db)
-- Spesifikasi: task/03-tenant-service/01-database.md
-- Ekstensi yang dibutuhkan (dibuat superuser di infra/postgres/init): tidak ada
-- ATURAN: berkas ini sudah final untuk fondasi. Perubahan skema = berkas baru 003_*.sql.
-- =====================================================================
CREATE TABLE plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(30) NOT NULL UNIQUE,
  name varchar(80) NOT NULL,
  price_monthly bigint,                            -- NULL = ditentukan tim bisnis
  price_yearly bigint,
  max_branches integer,                            -- NULL = tidak terbatas
  max_active_tutors integer,
  max_active_students integer,
  wa_quota_monthly integer,
  storage_mb integer,
  modules text[] NOT NULL DEFAULT '{}',
  is_available boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL,
  slug varchar(30) NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$'),
  status varchar(20) NOT NULL DEFAULT 'trial' CHECK (status IN ('trial', 'active', 'past_due', 'suspended', 'terminated')),
  plan_id uuid NOT NULL REFERENCES plans (id),
  city varchar(80),
  timezone varchar(32) NOT NULL DEFAULT 'Asia/Jakarta' CHECK (timezone IN ('Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura')),
  brand_color char(7) NOT NULL DEFAULT '#1E2A78',
  owner_user_id uuid,                              -- ref Identity & Access
  owner_email varchar(160) NOT NULL,
  owner_phone varchar(20),
  owner_pending boolean NOT NULL DEFAULT false,
  trial_ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tenant_status_histories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  from_status varchar(20),
  to_status varchar(20) NOT NULL,
  reason text,
  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tenant_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  domain varchar(253) NOT NULL UNIQUE,
  type varchar(10) NOT NULL CHECK (type IN ('subdomain', 'custom')),
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  plan_id uuid NOT NULL REFERENCES plans (id),
  billing_cycle varchar(10) NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'yearly')),
  price_snapshot bigint,
  current_period_start date NOT NULL,
  current_period_end date NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE subscription_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  subscription_id uuid NOT NULL REFERENCES subscriptions (id),
  number varchar(30) NOT NULL UNIQUE,              -- ARK/INV/{YYYY}/{MM}/{urut 5 digit}
  period_start date NOT NULL,
  period_end date NOT NULL,
  amount bigint NOT NULL CHECK (amount >= 0),
  status varchar(20) NOT NULL DEFAULT 'issued' CHECK (status IN ('draft', 'issued', 'paid', 'overdue', 'void')),
  due_date date NOT NULL,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  code varchar(10) NOT NULL,                       -- dipakai nomor kontrak & invoice, mis. JKS
  name varchar(120) NOT NULL,
  address text,
  latitude double precision,
  longitude double precision,
  opening_hours jsonb NOT NULL DEFAULT '{}',       -- {"1": ["08:00","21:00"], ...} 0=Minggu
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE TABLE rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  branch_id uuid NOT NULL REFERENCES branches (id),
  name varchar(60) NOT NULL,
  capacity smallint NOT NULL DEFAULT 1 CHECK (capacity > 0),
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (branch_id, name)
);

CREATE TABLE settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  branch_id uuid REFERENCES branches (id),         -- NULL = berlaku seluruh tenant
  key varchar(60) NOT NULL,
  value jsonb NOT NULL,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE NULLS NOT DISTINCT (tenant_id, branch_id, key)
);

CREATE TABLE feature_flags (
  code varchar(60) PRIMARY KEY,
  description text NOT NULL,
  default_enabled boolean NOT NULL DEFAULT false
);

CREATE TABLE tenant_feature_overrides (
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  flag_code varchar(60) NOT NULL REFERENCES feature_flags (code),
  enabled boolean NOT NULL,
  PRIMARY KEY (tenant_id, flag_code)
);

CREATE TABLE site_settings (
  tenant_id uuid PRIMARY KEY REFERENCES tenants (id),
  tagline varchar(160),
  about text,
  contact_phone varchar(20),
  contact_email varchar(160),
  hero_image_key text,
  sections jsonb NOT NULL DEFAULT '[]',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE platform_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid,
  action varchar(60) NOT NULL,
  target_type varchar(40) NOT NULL,
  target_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Paket contoh SRS Tabel 4.2 (nilai final ditentukan tim bisnis)
INSERT INTO plans (code, name, price_monthly, max_branches, max_active_tutors, max_active_students, modules) VALUES
  ('starter', 'Starter', NULL, 1, 20, 100, '{}'),
  ('reguler', 'Reguler', 299000, 3, 100, 500, '{payment_gateway}'),
  ('bisnis', 'Bisnis', NULL, NULL, NULL, NULL, '{payment_gateway,custom_domain,custom_rbac,audit_log}');

INSERT INTO feature_flags (code, description, default_enabled) VALUES
  ('payment_gateway', 'Pembayaran Midtrans (Fase 2)', false),
  ('custom_domain', 'Domain kustom Web Company Profile', false),
  ('custom_rbac', 'Peran kustom (Fase 2)', false),
  ('audit_log', 'Audit log lembaga (Fase 2)', false),
  ('review_before_send', 'Tinjau evaluasi sebelum dikirim ke orang tua', false);

-- ---------------------------------------------------------------------
-- Row-Level Security: lapisan pertahanan kedua isolasi tenant (SRS Bab 3.3).
-- Aktif melalui db.withTenant(); db.withSystem() hanya untuk job/relay.
-- ---------------------------------------------------------------------
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON branches
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON rooms
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON settings
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON site_settings
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE tenant_feature_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_feature_overrides FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tenant_feature_overrides
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');
