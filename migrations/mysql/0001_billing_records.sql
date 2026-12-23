-- Stripe IDs are case sensitive. The default MySQL collations are not.
CREATE TABLE IF NOT EXISTS billing_records (
  record_key VARCHAR(255) NOT NULL PRIMARY KEY,
  record_value VARCHAR(255) NOT NULL,
  expires_at BIGINT NULL,
  INDEX billing_records_expires_at (expires_at)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;
