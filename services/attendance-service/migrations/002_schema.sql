-- =====================================================================
-- Attendance & Session Service — skema domain (attendance_db)
-- Spesifikasi: task/07-attendance-service/01-database.md
-- Ekstensi yang dibutuhkan (dibuat superuser di infra/postgres/init): postgis
-- ATURAN: berkas ini sudah final untuk fondasi. Perubahan skema = berkas baru 003_*.sql.
-- =====================================================================
CREATE TABLE session_runs (
  session_id uuid PRIMARY KEY,                     -- ref Scheduling
  tenant_id uuid NOT NULL,
  contract_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  tutor_id uuid NOT NULL,
  mode varchar(20) NOT NULL CHECK (mode IN ('home_visit', 'branch', 'online')),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  is_substitution boolean NOT NULL DEFAULT false,
  student_ids uuid[] NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'ongoing' CHECK (status IN ('ongoing', 'done', 'reported', 'disputed', 'no_show', 'cancelled')),
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  reported_at timestamptz,
  actual_duration_min smallint,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX session_runs_day_idx ON session_runs (tenant_id, branch_id, starts_at);

CREATE TABLE attendances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  session_id uuid NOT NULL REFERENCES session_runs (session_id),
  type varchar(10) NOT NULL CHECK (type IN ('check_in', 'check_out')),
  lat double precision,
  lng double precision,
  location geography(Point, 4326),
  accuracy_m numeric(8, 2),
  distance_m numeric(10, 2),
  device_time timestamptz,
  server_time timestamptz NOT NULL DEFAULT now(),
  selfie_key text,
  anomaly_flags text[] NOT NULL DEFAULT '{}',
  reason text,
  device_info jsonb NOT NULL DEFAULT '{}',
  UNIQUE (session_id, type)
);
CREATE INDEX attendances_anomaly_idx ON attendances (tenant_id) WHERE cardinality(anomaly_flags) > 0;

CREATE TABLE session_reports (
  session_id uuid PRIMARY KEY REFERENCES session_runs (session_id),
  tenant_id uuid NOT NULL,
  subject_id uuid,                                 -- ref Master Data
  topic_id uuid,                                   -- ref Master Data
  material_notes text,
  photo_keys text[] NOT NULL DEFAULT '{}',
  submitted_at timestamptz NOT NULL DEFAULT now(),
  editable_until timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (cardinality(photo_keys) <= 3)
);

CREATE TABLE student_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  session_id uuid NOT NULL REFERENCES session_runs (session_id),
  student_id uuid NOT NULL,                        -- ref Master Data
  attendance varchar(10) NOT NULL CHECK (attendance IN ('present', 'sick', 'permitted', 'absent')),
  understanding_score smallint CHECK (understanding_score BETWEEN 1 AND 5),
  exercise_score numeric(5, 2),
  note_for_parent varchar(300),
  UNIQUE (session_id, student_id)
);

CREATE TABLE anomaly_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  session_id uuid NOT NULL REFERENCES session_runs (session_id),
  attendance_id uuid REFERENCES attendances (id),
  decision varchar(10) NOT NULL CHECK (decision IN ('approved', 'rejected')),
  note text,
  reviewed_by uuid NOT NULL,
  reviewed_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- Row-Level Security: lapisan pertahanan kedua isolasi tenant (SRS Bab 3.3).
-- Aktif melalui db.withTenant(); db.withSystem() hanya untuk job/relay.
-- ---------------------------------------------------------------------
ALTER TABLE session_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE session_runs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON session_runs
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE attendances ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendances FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON attendances
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE session_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE session_reports FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON session_reports
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE student_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_evaluations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON student_evaluations
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE anomaly_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE anomaly_reviews FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON anomaly_reviews
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');
