-- =====================================================================
-- Identity & Access Service — skema domain (identity_db)
-- Spesifikasi: task/02-identity-service/01-database.md
-- Ekstensi yang dibutuhkan (dibuat superuser di infra/postgres/init): tidak ada
-- ATURAN: berkas ini sudah final untuk fondasi. Perubahan skema = berkas baru 003_*.sql.
-- =====================================================================
-- Identity & Access: tabel tidak memakai RLS karena login terjadi sebelum konteks tenant ada.
-- WAJIB memfilter tenant_id secara eksplisit di setiap kueri repository.
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid,                                  -- NULL = pengguna platform (Super Admin)
  email varchar(160),
  phone varchar(20),
  full_name varchar(120) NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'active' CHECK (status IN ('invited', 'active', 'suspended', 'deactivated')),
  token_version integer NOT NULL DEFAULT 1,
  totp_secret_enc text,
  failed_login_count smallint NOT NULL DEFAULT 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (email IS NOT NULL OR phone IS NOT NULL)
);
CREATE UNIQUE INDEX users_tenant_email_uq ON users (tenant_id, lower(email)) WHERE tenant_id IS NOT NULL AND email IS NOT NULL;
CREATE UNIQUE INDEX users_platform_email_uq ON users (lower(email)) WHERE tenant_id IS NULL;
CREATE UNIQUE INDEX users_tenant_phone_uq ON users (tenant_id, phone) WHERE phone IS NOT NULL;

CREATE TABLE credentials (
  user_id uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  password_hash text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid,                                  -- NULL = peran bawaan sistem
  code varchar(40) NOT NULL,
  name varchar(80) NOT NULL,
  is_system boolean NOT NULL DEFAULT false,
  UNIQUE NULLS NOT DISTINCT (tenant_id, code)
);

CREATE TABLE permissions (
  code varchar(60) PRIMARY KEY,
  description text NOT NULL
);

CREATE TABLE user_roles (
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES roles (id),
  PRIMARY KEY (user_id, role_id)
);

CREATE TABLE user_permissions (
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  permission_code varchar(60) NOT NULL REFERENCES permissions (code),
  PRIMARY KEY (user_id, permission_code)
);

CREATE TABLE staff_branch_assignments (
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL,
  branch_id uuid NOT NULL,                         -- ref Tenant & Subscription (tanpa FK fisik)
  PRIMARY KEY (user_id, branch_id)
);

CREATE TABLE otp_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  phone varchar(20) NOT NULL,
  code_hash text NOT NULL,
  attempts smallint NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX otp_codes_lookup_idx ON otp_codes (tenant_id, phone, created_at DESC);

CREATE TABLE magic_link_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE refresh_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  family_id uuid NOT NULL,
  device_label varchar(120),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  replaced_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX refresh_tokens_user_idx ON refresh_tokens (user_id) WHERE revoked_at IS NULL;

CREATE TABLE login_audits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  tenant_id uuid,
  method varchar(20) NOT NULL CHECK (method IN ('password', 'otp', 'magic_link', 'refresh')),
  success boolean NOT NULL,
  ip inet,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO roles (tenant_id, code, name, is_system) VALUES
  (NULL, 'super_admin', 'Super Admin', true),
  (NULL, 'owner', 'Owner', true),
  (NULL, 'admin', 'Admin / Manajer', true),
  (NULL, 'tutor', 'Tentor', true),
  (NULL, 'parent', 'Orang Tua', true),
  (NULL, 'student', 'Siswa', true);

INSERT INTO permissions (code, description) VALUES
  ('finance:manage', 'Kelola invoice, pembayaran, dan draf payroll'),
  ('reports:view', 'Melihat laporan keuangan dan operasional'),
  ('rooms:manage', 'Kelola ruangan cabang');
