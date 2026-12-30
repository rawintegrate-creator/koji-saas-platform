-- ============================================================================
-- KOJI PLATFORM — LEADS, LEAD ACTIVITIES & BUILDER CONFIGS (MIGRATION 002)
-- Additive migration extending 001_multi_tenant_foundation.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS marketing_leads (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  work_email TEXT NOT NULL,
  business_name TEXT NOT NULL,
  industry TEXT NOT NULL,
  outlets INTEGER NOT NULL DEFAULT 1 CHECK (outlets >= 1),
  brands INTEGER NOT NULL DEFAULT 1 CHECK (brands >= 1),
  required_modules JSONB NOT NULL DEFAULT '[]'::jsonb,
  operational_challenges TEXT NOT NULL DEFAULT '',
  consultation_method TEXT NOT NULL DEFAULT 'video_call',
  recommended_track TEXT NOT NULL DEFAULT 'GROWTH' CHECK (recommended_track IN ('STARTER', 'GROWTH', 'SCALE', 'ENTERPRISE')),
  privacy_consent BOOLEAN NOT NULL DEFAULT true,
  source TEXT NOT NULL DEFAULT 'usekoji-marketing',
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'qualified', 'proposal_sent', 'converted', 'archived')),
  assigned_to TEXT,
  duplicate_of TEXT REFERENCES marketing_leads(id) ON DELETE SET NULL,
  converted_tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_marketing_leads_email ON marketing_leads (lower(work_email));
CREATE INDEX IF NOT EXISTS idx_marketing_leads_status_created ON marketing_leads (status, created_at DESC);

CREATE TABLE IF NOT EXISTS lead_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id TEXT NOT NULL REFERENCES marketing_leads(id) ON DELETE CASCADE,
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lead_activities_lead ON lead_activities (lead_id, created_at DESC);

CREATE TABLE IF NOT EXISTS tenant_navigation_configs (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 1,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tenant_form_schemas (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 1,
  fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE tenant_navigation_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_form_schemas ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'tenant_navigation_configs' AND policyname = 'tenant_isolation_nav_configs'
  ) THEN
    CREATE POLICY tenant_isolation_nav_configs ON tenant_navigation_configs
      USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'tenant_form_schemas' AND policyname = 'tenant_isolation_form_schemas'
  ) THEN
    CREATE POLICY tenant_isolation_form_schemas ON tenant_form_schemas
      USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
  END IF;
END $$;
