-- ============================================================================
-- KOJI PLATFORM — R&D, BUILDERS, SUPERADMIN OPS & ENTERPRISE DOMAINS (003)
-- Additive PostgreSQL migration with Row-Level Security (RLS)
-- ============================================================================

CREATE TABLE IF NOT EXISTS rnd_ingredients (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  supplier TEXT NOT NULL,
  unit TEXT NOT NULL,
  unit_cost_idr BIGINT NOT NULL DEFAULT 0,
  allergens JSONB NOT NULL DEFAULT '[]'::jsonb,
  calories_per_100 DOUBLE PRECISION NOT NULL DEFAULT 0,
  provenance_status TEXT NOT NULL DEFAULT 'supplier_spec',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS rnd_formula_versions (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL,
  version_label TEXT NOT NULL,
  change_reason TEXT NOT NULL,
  base_batch_yield DOUBLE PRECISION NOT NULL,
  yield_unit TEXT NOT NULL DEFAULT 'portions',
  packaging_cost_per_unit_idr BIGINT NOT NULL DEFAULT 0,
  lines JSONB NOT NULL DEFAULT '[]'::jsonb,
  calculated_hpp_per_unit_idr BIGINT NOT NULL DEFAULT 0,
  author_email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rnd_trial_batches (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL,
  version_id TEXT NOT NULL,
  batch_code TEXT NOT NULL,
  planned_qty DOUBLE PRECISION NOT NULL,
  actual_qty DOUBLE PRECISION NOT NULL,
  waste_qty DOUBLE PRECISION NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'passed',
  operator_email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rnd_sensory_evaluations (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL,
  trial_batch_id TEXT NOT NULL,
  evaluator_email TEXT NOT NULL,
  taste SMALLINT NOT NULL CHECK (taste BETWEEN 1 AND 5),
  aroma SMALLINT NOT NULL CHECK (aroma BETWEEN 1 AND 5),
  texture SMALLINT NOT NULL CHECK (texture BETWEEN 1 AND 5),
  appearance SMALLINT NOT NULL CHECK (appearance BETWEEN 1 AND 5),
  overall_score DOUBLE PRECISION NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS operational_rules (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  version INTEGER NOT NULL DEFAULT 1,
  nodes JSONB NOT NULL DEFAULT '[]'::jsonb,
  edges JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS operational_rule_executions (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  rule_id TEXT NOT NULL,
  triggered_by TEXT NOT NULL,
  input_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  matched BOOLEAN NOT NULL,
  actions_executed JSONB NOT NULL DEFAULT '[]'::jsonb,
  executed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS outlet_photo_reports (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  outlet TEXT NOT NULL,
  category TEXT NOT NULL,
  summary TEXT NOT NULL,
  checklist_passed BOOLEAN NOT NULL DEFAULT true,
  photo_ref TEXT NOT NULL,
  submitted_by TEXT NOT NULL,
  review_status TEXT NOT NULL DEFAULT 'pending',
  reviewed_by TEXT,
  review_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS platform_support_tickets (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  subject TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal',
  category TEXT NOT NULL DEFAULT 'technical',
  status TEXT NOT NULL DEFAULT 'open',
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS platform_feature_flags (
  key TEXT PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT false,
  rollout_percentage INTEGER NOT NULL DEFAULT 0 CHECK (rollout_percentage BETWEEN 0 AND 100),
  notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rnd_approvals (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL,
  version_id TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('approved', 'revision_requested', 'rejected')),
  reviewer_email TEXT NOT NULL,
  reviewer_role TEXT NOT NULL,
  reason TEXT NOT NULL,
  shelf_life_days INTEGER,
  packaging_spec TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS staff_roster_entries (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  staff_name TEXT NOT NULL,
  role TEXT NOT NULL,
  outlet TEXT NOT NULL,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS enterprise_tables (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  zone TEXT NOT NULL,
  seats INTEGER NOT NULL CHECK (seats >= 1),
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'occupied', 'reserved', 'cleaning')),
  guest_name TEXT,
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS enterprise_deliveries (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_ref TEXT NOT NULL,
  zone TEXT NOT NULL,
  courier_name TEXT NOT NULL,
  fee_idr BIGINT NOT NULL DEFAULT 0 CHECK (fee_idr >= 0),
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'assigned', 'in_transit', 'delivered', 'failed')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS enterprise_screens (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  screen_type TEXT NOT NULL CHECK (screen_type IN ('menu_board', 'queue_display', 'promo_screen')),
  outlet TEXT NOT NULL,
  playlist_name TEXT NOT NULL,
  online BOOLEAN NOT NULL DEFAULT true,
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tenant_storefront_configs (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  brand_name TEXT NOT NULL,
  primary_color TEXT NOT NULL DEFAULT '#E85B19',
  tagline TEXT NOT NULL DEFAULT '',
  kiosk_enabled BOOLEAN NOT NULL DEFAULT true,
  customer_display_enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS customer_display_states (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  terminal_id TEXT NOT NULL DEFAULT 'POS-01',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_idr BIGINT NOT NULL DEFAULT 0 CHECK (total_idr >= 0),
  status TEXT NOT NULL DEFAULT 'idle' CHECK (status IN ('idle', 'ringing', 'awaiting_payment', 'paid')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS platform_quotas (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  max_outlets INTEGER NOT NULL DEFAULT 3 CHECK (max_outlets >= 1),
  max_users INTEGER NOT NULL DEFAULT 25 CHECK (max_users >= 1),
  max_storage_mb INTEGER NOT NULL DEFAULT 2048 CHECK (max_storage_mb >= 128),
  max_ai_calls_monthly INTEGER NOT NULL DEFAULT 500 CHECK (max_ai_calls_monthly >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Tenant-scoped indexes
CREATE INDEX IF NOT EXISTS idx_rnd_ingredients_tenant ON rnd_ingredients (tenant_id);
CREATE INDEX IF NOT EXISTS idx_rnd_versions_tenant_proj ON rnd_formula_versions (tenant_id, project_id);
CREATE INDEX IF NOT EXISTS idx_rnd_trials_tenant_proj ON rnd_trial_batches (tenant_id, project_id);
CREATE INDEX IF NOT EXISTS idx_rnd_evals_tenant_proj ON rnd_sensory_evaluations (tenant_id, project_id);
CREATE INDEX IF NOT EXISTS idx_rnd_approvals_tenant_proj ON rnd_approvals (tenant_id, project_id);
CREATE INDEX IF NOT EXISTS idx_op_rules_tenant ON operational_rules (tenant_id);
CREATE INDEX IF NOT EXISTS idx_op_rule_execs_tenant_rule ON operational_rule_executions (tenant_id, rule_id, executed_at DESC);
CREATE INDEX IF NOT EXISTS idx_photo_reports_tenant_status ON outlet_photo_reports (tenant_id, review_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_roster_tenant_start ON staff_roster_entries (tenant_id, start_at);
CREATE INDEX IF NOT EXISTS idx_tables_tenant ON enterprise_tables (tenant_id);
CREATE INDEX IF NOT EXISTS idx_deliveries_tenant_status ON enterprise_deliveries (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_screens_tenant ON enterprise_screens (tenant_id);

-- Enforce Row-Level Security (RLS) on all tenant-owned tables (idempotent)
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      ('rnd_ingredients', 'tenant_isolation_rnd_ingredients'),
      ('rnd_formula_versions', 'tenant_isolation_rnd_formula_versions'),
      ('rnd_trial_batches', 'tenant_isolation_rnd_trial_batches'),
      ('rnd_sensory_evaluations', 'tenant_isolation_rnd_sensory_evaluations'),
      ('rnd_approvals', 'tenant_isolation_rnd_approvals'),
      ('operational_rules', 'tenant_isolation_operational_rules'),
      ('operational_rule_executions', 'tenant_isolation_operational_rule_executions'),
      ('outlet_photo_reports', 'tenant_isolation_outlet_photo_reports'),
      ('staff_roster_entries', 'tenant_isolation_staff_roster_entries'),
      ('enterprise_tables', 'tenant_isolation_enterprise_tables'),
      ('enterprise_deliveries', 'tenant_isolation_enterprise_deliveries'),
      ('enterprise_screens', 'tenant_isolation_enterprise_screens'),
      ('tenant_storefront_configs', 'tenant_isolation_tenant_storefront_configs'),
      ('customer_display_states', 'tenant_isolation_customer_display_states')
    ) AS t(tbl, pol)
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', rec.tbl);
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = current_schema() AND tablename = rec.tbl AND policyname = rec.pol
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON %I USING (tenant_id = NULLIF(current_setting(''app.current_tenant_id'', true), '''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.current_tenant_id'', true), '''')::uuid)',
        rec.pol,
        rec.tbl
      );
    END IF;
  END LOOP;
END $$;
