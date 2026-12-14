ALTER TABLE invoices ADD COLUMN reminder_days integer[] NOT NULL DEFAULT '{}';
