-- ============================================================================
-- KOJI PLATFORM — TENANT BACK OFFICE V3.0 (010)
-- Dynamic Navigation Builder, Dynamic Form Builder, Shift Template Versioning
-- & Immutable R&D Release Snapshots — with strict tenant_id & FORCE RLS.
-- ============================================================================

-- 1. Dynamic Navigation Builder Versions (immutable published history)
CREATE TABLE IF NOT EXISTS navigation_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'published', 'archived')),
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  impact_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  published_by TEXT,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, version_number)
);
CREATE INDEX IF NOT EXISTS idx_navigation_versions_tenant_status
  ON navigation_versions (tenant_id, status, version_number DESC);

-- 2. Dynamic Form Definitions (allowlisted host extension points)
CREATE TABLE IF NOT EXISTS dynamic_form_definitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  extension_point TEXT NOT NULL CHECK (
    extension_point IN ('outlet_report', 'inspection', 'task_checklist', 'product_brief', 'internal_request')
  ),
  name TEXT NOT NULL,
  pii_sensitivity TEXT NOT NULL DEFAULT 'internal' CHECK (
    pii_sensitivity IN ('public', 'internal', 'confidential', 'restricted_pii')
  ),
  allow_nihil BOOLEAN NOT NULL DEFAULT false,
  active_version_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_form_defs_tenant_ext
  ON dynamic_form_definitions (tenant_id, extension_point);

-- 3. Immutable Dynamic Form Versions
CREATE TABLE IF NOT EXISTS dynamic_form_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  form_id UUID NOT NULL REFERENCES dynamic_form_definitions(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'published', 'archived')),
  fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  published_by TEXT,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, form_id, version_number)
);

-- 4. Dynamic Form Submissions (pinned to exact form_version_id + schema_snapshot)
CREATE TABLE IF NOT EXISTS dynamic_form_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  form_id UUID NOT NULL REFERENCES dynamic_form_definitions(id) ON DELETE RESTRICT,
  form_version_id UUID NOT NULL REFERENCES dynamic_form_versions(id) ON DELETE RESTRICT,
  schema_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_nihil BOOLEAN NOT NULL DEFAULT false,
  submitted_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_form_submissions_tenant_form
  ON dynamic_form_submissions (tenant_id, form_id, created_at DESC);

-- 5. Shift Template Versions
CREATE TABLE IF NOT EXISTS shift_template_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  columns JSONB NOT NULL DEFAULT '[]'::jsonb,
  effective_from TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, version_number)
);

-- 6. Immutable Shift Execution Logs (pinned to schema_version + template_snapshot)
CREATE TABLE IF NOT EXISTS shift_execution_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  shift_date TEXT NOT NULL,
  schema_version INTEGER NOT NULL,
  template_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  completions JSONB NOT NULL DEFAULT '[]'::jsonb,
  actor_email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_shift_exec_logs_tenant_date
  ON shift_execution_logs (tenant_id, shift_date DESC);

-- 7. Immutable KOJI R&D Production Release Snapshots (SHA-256 snapshot_hash)
CREATE TABLE IF NOT EXISTS rnd_release_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  project_id TEXT NOT NULL,
  version_label TEXT NOT NULL,
  snapshot_hash TEXT NOT NULL,
  approval_ref TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  released_by TEXT NOT NULL,
  released_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, project_id, version_label)
);

-- 8. Enforce ENABLE + FORCE ROW LEVEL SECURITY across all 7 V3.0 tenant-owned tables
DO $$
DECLARE
  tbl TEXT;
  pol TEXT;
BEGIN
  FOR tbl IN
    SELECT unnest(ARRAY[
      'navigation_versions',
      'dynamic_form_definitions',
      'dynamic_form_versions',
      'dynamic_form_submissions',
      'shift_template_versions',
      'shift_execution_logs',
      'rnd_release_snapshots'
    ])
  LOOP
    pol := 'tenant_isolation_force_' || tbl;
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = current_schema() AND tablename = tbl AND policyname = pol
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON %I USING (tenant_id = NULLIF(current_setting(''app.current_tenant_id'', true), '''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.current_tenant_id'', true), '''')::uuid)',
        pol,
        tbl
      );
    END IF;
  END LOOP;
END $$;
