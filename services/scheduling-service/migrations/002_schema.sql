-- =====================================================================
-- Scheduling Service — skema domain (scheduling_db)
-- Spesifikasi: task/06-scheduling-service/01-database.md
-- Ekstensi yang dibutuhkan (dibuat superuser di infra/postgres/init): btree_gist, postgis
-- ATURAN: berkas ini sudah final untuk fondasi. Perubahan skema = berkas baru 003_*.sql.
-- =====================================================================
-- Salinan ringkas kontrak dari event contract.created/updated (read model milik Scheduling).
CREATE TABLE contract_snapshots (
  contract_id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  family_id uuid NOT NULL,
  tutor_id uuid,
  mode varchar(20) NOT NULL CHECK (mode IN ('home_visit', 'branch', 'online')),
  room_id uuid,
  meeting_url text,
  reference_point geography(Point, 4326),
  session_duration_min smallint NOT NULL,
  quota_total smallint NOT NULL,
  student_ids uuid[] NOT NULL,
  status varchar(20) NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE schedule_patterns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  contract_id uuid NOT NULL,                       -- ref CRM & Contract
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_time time NOT NULL,
  end_time time NOT NULL,
  schedule_type varchar(10) NOT NULL CHECK (schedule_type IN ('fixed', 'tentative')),
  valid_from date NOT NULL,
  status varchar(10) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time > start_time)
);
CREATE INDEX schedule_patterns_contract_idx ON schedule_patterns (tenant_id, contract_id);

CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  branch_id uuid NOT NULL,                         -- ref Tenant & Subscription
  contract_id uuid NOT NULL,                       -- ref CRM & Contract
  schedule_pattern_id uuid REFERENCES schedule_patterns (id),
  tutor_id uuid NOT NULL,                          -- ref Master Data (tentor pelaksana)
  room_id uuid,                                    -- ref Tenant & Subscription
  mode varchar(20) NOT NULL CHECK (mode IN ('home_visit', 'branch', 'online')),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  reference_point geography(Point, 4326),          -- salinan titik acuan saat sesi dibuat
  meeting_url text,
  status varchar(20) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'on_hold', 'ongoing', 'done', 'reported', 'disputed', 'rescheduled', 'cancelled', 'no_show')),
  is_substitution boolean NOT NULL DEFAULT false,
  rescheduled_from_id uuid REFERENCES sessions (id),
  cancel_reason text,
  reported_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  CONSTRAINT sessions_no_room_overlap EXCLUDE USING gist (
    tenant_id WITH =, room_id WITH =, tstzrange(starts_at, ends_at) WITH &&
  ) WHERE (room_id IS NOT NULL AND status NOT IN ('cancelled', 'rescheduled')),
  CONSTRAINT sessions_no_tutor_overlap EXCLUDE USING gist (
    tenant_id WITH =, tutor_id WITH =, tstzrange(starts_at, ends_at) WITH &&
  ) WHERE (status NOT IN ('cancelled', 'rescheduled'))
);
CREATE INDEX sessions_calendar_idx ON sessions (tenant_id, branch_id, starts_at);
CREATE INDEX sessions_tutor_idx ON sessions (tenant_id, tutor_id, starts_at);
CREATE INDEX sessions_contract_idx ON sessions (tenant_id, contract_id, starts_at);

CREATE TABLE session_students (
  session_id uuid NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  student_id uuid NOT NULL,                        -- ref Master Data
  tenant_id uuid NOT NULL,
  PRIMARY KEY (session_id, student_id)
);
CREATE INDEX session_students_student_idx ON session_students (tenant_id, student_id);

CREATE TABLE session_status_histories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  session_id uuid NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  from_status varchar(20),
  to_status varchar(20) NOT NULL,
  reason text,
  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE job_order_sequences (
  tenant_id uuid PRIMARY KEY,
  last_number integer NOT NULL DEFAULT 2000
);

CREATE TABLE job_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  contract_id uuid NOT NULL,                       -- ref CRM & Contract
  branch_id uuid NOT NULL,
  code varchar(12) NOT NULL,                       -- mis. C-2051
  summary text NOT NULL,
  subjects_text varchar(200) NOT NULL,
  level_text varchar(60) NOT NULL,
  mode varchar(20) NOT NULL,
  district varchar(80),
  gender_requirement varchar(10) NOT NULL DEFAULT 'any' CHECK (gender_requirement IN ('any', 'male', 'female')),
  subject_ids uuid[] NOT NULL,
  level_id uuid,
  fee_display bigint NOT NULL,
  duration_min smallint NOT NULL,
  schedule_preference text,
  apply_deadline timestamptz NOT NULL,
  eligible_tutor_ids uuid[] NOT NULL DEFAULT '{}',
  status varchar(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'filled', 'expired', 'cancelled')),
  filled_tutor_id uuid,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);
CREATE INDEX job_orders_open_idx ON job_orders (tenant_id, status, apply_deadline);

CREATE TABLE job_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  job_order_id uuid NOT NULL REFERENCES job_orders (id) ON DELETE CASCADE,
  tutor_id uuid NOT NULL,                          -- ref Master Data
  note text,
  proposed_time text,
  status varchar(20) NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'accepted', 'rejected', 'withdrawn')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (job_order_id, tutor_id)
);

CREATE TABLE reschedule_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  session_id uuid NOT NULL REFERENCES sessions (id),
  requested_by uuid NOT NULL,
  requester_role varchar(10) NOT NULL CHECK (requester_role IN ('tutor', 'parent')),
  type varchar(20) NOT NULL CHECK (type IN ('reschedule', 'leave', 'substitute')),
  proposed_starts_at timestamptz,
  reason text NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- Row-Level Security: lapisan pertahanan kedua isolasi tenant (SRS Bab 3.3).
-- Aktif melalui db.withTenant(); db.withSystem() hanya untuk job/relay.
-- ---------------------------------------------------------------------
ALTER TABLE contract_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE contract_snapshots FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON contract_snapshots
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE schedule_patterns ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedule_patterns FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON schedule_patterns
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON sessions
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE session_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE session_students FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON session_students
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE session_status_histories ENABLE ROW LEVEL SECURITY;
ALTER TABLE session_status_histories FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON session_status_histories
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE job_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_orders FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON job_orders
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE job_order_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_order_sequences FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON job_order_sequences
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE job_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_applications FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON job_applications
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');

ALTER TABLE reschedule_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE reschedule_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON reschedule_requests
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on')
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid OR current_setting('app.bypass_rls', true) = 'on');
