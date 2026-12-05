-- =====================================================================
-- User & Master Data Service — skema domain (masterdata_db)
-- Spesifikasi: task/04-masterdata-service/01-database.md
-- Ekstensi yang dibutuhkan (dibuat superuser di infra/postgres/init): postgis
-- ATURAN: berkas ini sudah final untuk fondasi. Perubahan skema = berkas baru 003_*.sql.
-- =====================================================================
CREATE TABLE levels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  code varchar(20) NOT NULL,
  name varchar(60) NOT NULL,
  sort_order smallint NOT NULL DEFAULT 0,
  UNIQUE (tenant_id, code)
);

CREATE TABLE subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  code varchar(20) NOT NULL,
  name varchar(80) NOT NULL,
  UNIQUE (tenant_id, code)
);

CREATE TABLE topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  subject_id uuid NOT NULL REFERENCES subjects (id),
  level_id uuid NOT NULL REFERENCES levels (id),
  name varchar(160) NOT NULL,
  sort_order smallint NOT NULL DEFAULT 0
);
CREATE INDEX topics_lookup_idx ON topics (tenant_id, subject_id, level_id);

CREATE TABLE tutor_tiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  code varchar(20) NOT NULL,
  name varchar(60) NOT NULL,
  UNIQUE (tenant_id, code)
);

CREATE TABLE packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  code varchar(30) NOT NULL,
  name varchar(120) NOT NULL,
  class_type varchar(20) NOT NULL CHECK (class_type IN ('private', 'semi_private', 'group')),
  max_students smallint NOT NULL DEFAULT 1 CHECK (max_students > 0),
  mode varchar(20) CHECK (mode IN ('home_visit', 'branch', 'online')),   -- NULL = semua mode
  billing_scheme varchar(10) NOT NULL DEFAULT 'prepaid' CHECK (billing_scheme IN ('prepaid', 'monthly')),
  session_duration_min smallint NOT NULL CHECK (session_duration_min > 0),
  quota_sessions smallint NOT NULL DEFAULT 0 CHECK (quota_sessions >= 0),
  price_per_session bigint NOT NULL CHECK (price_per_session >= 0),
  tutor_fee_per_session bigint NOT NULL CHECK (tutor_fee_per_session >= 0),
  transport_fee bigint NOT NULL DEFAULT 0 CHECK (transport_fee >= 0),
  transport_billing varchar(20) NOT NULL DEFAULT 'none' CHECK (transport_billing IN ('charge_parent', 'pay_tutor', 'both', 'none')),
  registration_fee bigint NOT NULL DEFAULT 0 CHECK (registration_fee >= 0),
  is_active boolean NOT NULL DEFAULT true,
  is_public boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE TABLE package_subjects (
  package_id uuid NOT NULL REFERENCES packages (id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES subjects (id),
  tenant_id uuid NOT NULL,
  PRIMARY KEY (package_id, subject_id)
);

CREATE TABLE tutors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  user_id uuid UNIQUE,                             -- ref Identity & Access
  full_name varchar(120) NOT NULL,
  gender varchar(10) NOT NULL CHECK (gender IN ('male', 'female')),
  phone varchar(20) NOT NULL,
  email varchar(160),
  tier_id uuid REFERENCES tutor_tiers (id),
  status varchar(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'suspended', 'blocked', 'archived')),
  domicile_address text,
  domicile_point geography(Point, 4326),
  service_districts text[] NOT NULL DEFAULT '{}',
  bank_name varchar(60),
  bank_account_enc text,
  nik_enc text,
  rating numeric(2, 1),
  compliance_points smallint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, phone)
);
CREATE INDEX tutors_status_idx ON tutors (tenant_id, status);

CREATE TABLE tutor_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  tutor_id uuid NOT NULL REFERENCES tutors (id) ON DELETE CASCADE,
  type varchar(20) NOT NULL CHECK (type IN ('ktp', 'cv', 'ijazah', 'other')),
  object_key text NOT NULL,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tutor_competencies (
  tutor_id uuid NOT NULL REFERENCES tutors (id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES subjects (id),
  level_id uuid NOT NULL REFERENCES levels (id),
  tenant_id uuid NOT NULL,
  approved_at timestamptz,
  PRIMARY KEY (tutor_id, subject_id, level_id)
);

CREATE TABLE tutor_availabilities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  tutor_id uuid NOT NULL REFERENCES tutors (id) ON DELETE CASCADE,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_time time NOT NULL,
  end_time time NOT NULL,
  CHECK (end_time > start_time)
);

CREATE TABLE tutor_unavailable_dates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  tutor_id uuid NOT NULL REFERENCES tutors (id) ON DELETE CASCADE,
  date date NOT NULL,
  reason text
);

CREATE TABLE families (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  name varchar(120) NOT NULL,
  primary_phone varchar(20) NOT NULL,
  email varchar(160),
  parent_user_id uuid,                             -- ref Identity & Access
  lead_id uuid UNIQUE,                             -- ref CRM & Contract (idempotensi konversi)
  lead_source varchar(30),
  wa_opt_in boolean NOT NULL DEFAULT true,
  consent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, primary_phone)
);

CREATE TABLE family_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  family_id uuid NOT NULL REFERENCES families (id) ON DELETE CASCADE,
  label varchar(40) NOT NULL DEFAULT 'Rumah',
  address_text text NOT NULL,
  district varchar(80),
  city varchar(80),
  place_id varchar(255),
  location geography(Point, 4326),
  is_default boolean NOT NULL DEFAULT false
);

CREATE TABLE students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  family_id uuid NOT NULL REFERENCES families (id),
  full_name varchar(120) NOT NULL,
  gender varchar(10) CHECK (gender IN ('male', 'female')),
  birth_date date,
  school varchar(120),
  level_id uuid REFERENCES levels (id),
  grade varchar(20),
  user_id uuid,                                    -- ref Identity & Access
  pedagogical_profile jsonb NOT NULL DEFAULT '{}',
  medical_notes_enc text,
  status varchar(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'alumni')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX students_family_idx ON students (tenant_id, family_id);

CREATE TABLE holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  branch_id uuid,                                  -- NULL = seluruh tenant
  date date NOT NULL,
  name varchar(120) NOT NULL
);

CREATE TABLE import_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  type varchar(20) NOT NULL CHECK (type IN ('families', 'students', 'tutors', 'contracts')),
  object_key text NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'preview' CHECK (status IN ('preview', 'queued', 'running', 'done', 'failed')),
  total_rows integer NOT NULL DEFAULT 0,
  success_rows integer NOT NULL DEFAULT 0,
  failed_rows integer NOT NULL DEFAULT 0,
  errors jsonb NOT NULL DEFAULT '[]',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

-- ---------------------------------------------------------------------
-- Row-Level Security: lapisan pertahanan kedua isolasi tenant (SRS Bab 3.3).
-- Aktif melalui db.withTenant(); db.withSystem() hanya untuk job/relay.
-- ---------------------------------------------------------------------
ALTER TABLE levels ENABLE ROW LEVEL SECURITY;
ALTER TABLE levels FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON levels
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE subjects FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON subjects
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE topics FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON topics
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE tutor_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE tutor_tiers FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tutor_tiers
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE packages FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON packages
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE package_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE package_subjects FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON package_subjects
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE tutors ENABLE ROW LEVEL SECURITY;
ALTER TABLE tutors FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tutors
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE tutor_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE tutor_documents FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tutor_documents
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE tutor_competencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE tutor_competencies FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tutor_competencies
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE tutor_availabilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE tutor_availabilities FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tutor_availabilities
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE tutor_unavailable_dates ENABLE ROW LEVEL SECURITY;
ALTER TABLE tutor_unavailable_dates FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tutor_unavailable_dates
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE families ENABLE ROW LEVEL SECURITY;
ALTER TABLE families FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON families
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE family_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_addresses FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON family_addresses
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE students FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON students
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE holidays FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON holidays
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE import_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE import_jobs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON import_jobs
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');
