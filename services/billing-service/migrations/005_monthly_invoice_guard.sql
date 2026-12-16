ALTER TABLE invoices ADD COLUMN IF NOT EXISTS monthly_key varchar(7);
CREATE UNIQUE INDEX IF NOT EXISTS invoices_monthly_once_uq
  ON invoices (tenant_id, contract_id, monthly_key)
  WHERE monthly_key IS NOT NULL;
