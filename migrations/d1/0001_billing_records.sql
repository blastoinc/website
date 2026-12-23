CREATE TABLE IF NOT EXISTS billing_records (
  record_key TEXT NOT NULL PRIMARY KEY,
  record_value TEXT NOT NULL,
  expires_at INTEGER
);
CREATE INDEX IF NOT EXISTS billing_records_expires_at ON billing_records (expires_at);
