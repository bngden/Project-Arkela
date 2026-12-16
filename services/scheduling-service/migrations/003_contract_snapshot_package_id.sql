-- SCH-34 needs package identity to verify billing_scheme through Master Data.
-- No cross-service foreign key: packages are owned by Master Data.
ALTER TABLE contract_snapshots ADD COLUMN package_id uuid;
CREATE INDEX contract_snapshots_package_idx
  ON contract_snapshots (tenant_id, package_id, status)
  WHERE package_id IS NOT NULL;
