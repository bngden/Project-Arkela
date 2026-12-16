ALTER TABLE telegram_links RENAME COLUMN family_id TO subject_id;
ALTER TABLE telegram_links RENAME COLUMN parent_user_id TO user_id;
ALTER TABLE telegram_links ADD COLUMN subject_type text NOT NULL DEFAULT 'family'
  CHECK (subject_type IN ('family','tutor'));
ALTER TABLE telegram_links DROP CONSTRAINT telegram_links_pkey;
ALTER TABLE telegram_links ADD PRIMARY KEY (tenant_id,subject_type,subject_id);
