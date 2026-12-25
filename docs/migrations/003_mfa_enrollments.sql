-- KOJI SaaS Platform — Migration 003: TOTP MFA Enrollments & Replay Protection
-- Compatible with PostgreSQL 16+

CREATE TABLE IF NOT EXISTS mfa_enrollments (
  email TEXT PRIMARY KEY,
  secret_base32 TEXT NOT NULL,
  recovery_hashes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  last_totp_step BIGINT,
  verified_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mfa_enrollments_enabled
  ON mfa_enrollments (enabled)
  WHERE enabled = TRUE;

-- Enable & FORCE Row-Level Security so only the platform operator
-- (or an explicit per-email session setting) can read/modify MFA secrets.
ALTER TABLE mfa_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE mfa_enrollments FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mfa_enrollments_isolation ON mfa_enrollments;
CREATE POLICY mfa_enrollments_isolation ON mfa_enrollments
  USING (
    current_setting('app.is_platform_operator', true) = 'true'
    OR lower(email) = lower(NULLIF(current_setting('app.current_user_email', true), ''))
  )
  WITH CHECK (
    current_setting('app.is_platform_operator', true) = 'true'
    OR lower(email) = lower(NULLIF(current_setting('app.current_user_email', true), ''))
  );
