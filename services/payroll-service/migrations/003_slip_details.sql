ALTER TABLE fee_snapshots ADD COLUMN subject_ids uuid[] NOT NULL DEFAULT '{}';
ALTER TABLE payroll_items ADD COLUMN subject_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN student_ids uuid[] NOT NULL DEFAULT '{}';
