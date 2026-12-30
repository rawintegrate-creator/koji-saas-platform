-- ============================================================================
-- KOJI PLATFORM — MULTI-TENANT POSTGRESQL FOUNDATION (MIGRATION 001)
-- Enforces: One Platform, Many Tenants, Entitlement-Before-Permission, RLS
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Platform Core: Tenants, Brands & Branches (Outlets)
CREATE TABLE IF NOT EXISTS tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('trial', 'active', 'suspended', 'cancelled')),
  default_locale TEXT NOT NULL DEFAULT 'EN',
  timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
  currency TEXT NOT NULL DEFAULT 'IDR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS brands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  theme_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, slug)
);

CREATE TABLE IF NOT EXISTS branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  brand_id UUID REFERENCES brands(id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  geofence_radius_m INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

-- 2. Identity & Access: Platform Actors vs Tenant Memberships
CREATE TABLE IF NOT EXISTS platform_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  platform_role TEXT NOT NULL CHECK (platform_role IN ('platform_owner', 'platform_admin', 'support_agent', 'billing_admin', 'security_auditor', 'tenant_user')),
  mfa_enabled BOOLEAN NOT NULL DEFAULT false,
  password_hash TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tenant_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES platform_users(id) ON DELETE RESTRICT,
  tenant_role TEXT NOT NULL CHECK (tenant_role IN ('owner', 'hq_admin', 'manager', 'cashier', 'barista', 'kitchen', 'waiter', 'driver', 'hr', 'finance', 'rnd', 'investor')),
  all_branches BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('invited', 'active', 'suspended', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, user_id)
);

CREATE TABLE IF NOT EXISTS branch_grants (
  membership_id UUID NOT NULL REFERENCES tenant_memberships(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  PRIMARY KEY (membership_id, branch_id)
);

-- 3. Feature Catalog, Plans & Entitlement Engine (35 Module Groups)
CREATE TABLE IF NOT EXISTS feature_catalog (
  feature_key TEXT PRIMARY KEY,
  module_number TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'beta', 'deprecated')),
  requires_keys TEXT[] NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  price_monthly_idr BIGINT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS plan_features (
  plan_id UUID NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  feature_key TEXT NOT NULL REFERENCES feature_catalog(feature_key) ON DELETE CASCADE,
  PRIMARY KEY (plan_id, feature_key)
);

CREATE TABLE IF NOT EXISTS tenant_entitlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  feature_key TEXT NOT NULL REFERENCES feature_catalog(feature_key) ON DELETE RESTRICT,
  source TEXT NOT NULL CHECK (source IN ('plan', 'addon', 'override', 'trial')),
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  effective_from TIMESTAMPTZ NOT NULL DEFAULT now(),
  effective_until TIMESTAMPTZ,
  quota_limit JSONB,
  reason TEXT NOT NULL,
  granted_by UUID REFERENCES platform_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, feature_key, source)
);

-- 4. Append-Only Audit Events
CREATE TABLE IF NOT EXISTS audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES platform_users(id),
  actor_role TEXT NOT NULL,
  tenant_id UUID REFERENCES tenants(id),
  branch_id UUID REFERENCES branches(id),
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  reason TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Core Operational Domain Tables (Row-Level Security Enforced)
CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price_idr BIGINT NOT NULL CHECK (price_idr >= 0),
  hpp_idr BIGINT NOT NULL DEFAULT 0 CHECK (hpp_idr >= 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, sku)
);

CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  order_number TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('pos', 'qr_table', 'kiosk', 'storefront', 'delivery')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled', 'refunded')),
  idempotency_key TEXT NOT NULL,
  total_idr BIGINT NOT NULL CHECK (total_idr >= 0),
  snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS rnd_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'concept' CHECK (stage IN ('concept', 'formula', 'trial', 'evaluation', 'approval', 'released', 'archived')),
  target_price_idr BIGINT,
  estimated_hpp_idr BIGINT,
  allergens TEXT[] NOT NULL DEFAULT '{}',
  released_recipe_snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

-- Enable Row-Level Security (RLS) on tenant-owned tables (idempotent)
ALTER TABLE brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE rnd_projects ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      ('brands', 'tenant_isolation_brands'),
      ('branches', 'tenant_isolation_branches'),
      ('tenant_memberships', 'tenant_isolation_memberships'),
      ('tenant_entitlements', 'tenant_isolation_entitlements'),
      ('products', 'tenant_isolation_products'),
      ('orders', 'tenant_isolation_orders'),
      ('rnd_projects', 'tenant_isolation_rnd_projects')
    ) AS t(tbl, pol)
  LOOP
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

-- Helpful tenant-scoped indexes
CREATE INDEX IF NOT EXISTS idx_brands_tenant ON brands (tenant_id);
CREATE INDEX IF NOT EXISTS idx_branches_tenant ON branches (tenant_id);
CREATE INDEX IF NOT EXISTS idx_memberships_tenant_user ON tenant_memberships (tenant_id, user_id);
CREATE INDEX IF NOT EXISTS idx_entitlements_tenant_feature ON tenant_entitlements (tenant_id, feature_key);
CREATE INDEX IF NOT EXISTS idx_audit_events_tenant_created ON audit_events (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_tenant_status ON products (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_orders_tenant_created ON orders (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rnd_projects_tenant_stage ON rnd_projects (tenant_id, stage);

-- Seed flagship tenant KOJI SPACE (idempotent)
INSERT INTO tenants (slug, name, status)
VALUES ('koji-space', 'KOJI SPACE', 'active')
ON CONFLICT (slug) DO NOTHING;
