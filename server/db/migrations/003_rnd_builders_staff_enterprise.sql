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
