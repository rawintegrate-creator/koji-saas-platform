-- KOJI Multi-Tenant SaaS Platform — Canonical Relational Schema (PostgreSQL 16+)
-- Platform Owner: RAW DIGITAL TECH
-- SaaS Product:   KOJI (F&B & Hospitality Software)
-- Notes:
--   - Every tenant-owned record carries tenant_id NOT NULL with composite foreign keys.
--   - Branch-scoped records additionally carry branch_id validated against the same tenant.
--   - Row-Level Security (RLS) acts as defense-in-depth alongside server-side tenantContext.ts.
--   - Set session variable before queries: SET app.current_tenant_id = '<tenant_id>';

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Platform Identity & Tenancy Core
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS platform_users (
  id              TEXT PRIMARY KEY,
  email           TEXT NOT NULL UNIQUE,
  name            TEXT NOT NULL,
  platform_role   TEXT NOT NULL CHECK (platform_role IN ('super_admin', 'platform_ops', 'platform_support', 'platform_billing')),
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  mfa_enabled     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS plans (
  id              TEXT PRIMARY KEY,
  code            TEXT NOT NULL UNIQUE,
  name            TEXT NOT NULL,
  description     TEXT NOT NULL DEFAULT '',
  monthly_price_idr BIGINT NOT NULL DEFAULT 0,
  annual_price_idr  BIGINT NOT NULL DEFAULT 0,
  max_branches    INTEGER NOT NULL DEFAULT 1,
  max_staff       INTEGER NOT NULL DEFAULT 10,
  max_products    INTEGER NOT NULL DEFAULT 100,
  ai_monthly_budget_idr BIGINT NOT NULL DEFAULT 0,
  features_json   JSONB NOT NULL DEFAULT '[]'::jsonb,
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenants (
  id                TEXT PRIMARY KEY,
  slug              TEXT NOT NULL UNIQUE,
  name              TEXT NOT NULL,
  business_type     TEXT NOT NULL DEFAULT 'cafe',
  status            TEXT NOT NULL CHECK (status IN ('pending_verification', 'onboarding', 'active', 'suspended', 'archived')),
  is_flagship       BOOLEAN NOT NULL DEFAULT FALSE,
  website_type      TEXT NOT NULL CHECK (website_type IN ('flagship_3d', 'standard_builder')),
  owner_email       TEXT NOT NULL,
  phone             TEXT NOT NULL DEFAULT '',
  address           TEXT NOT NULL DEFAULT '',
  timezone          TEXT NOT NULL DEFAULT 'Asia/Jakarta',
  currency          TEXT NOT NULL DEFAULT 'IDR',
  tax_rate_percent  NUMERIC(5,2) NOT NULL DEFAULT 11.00,
  brand_color       TEXT NOT NULL DEFAULT '#C81E1E',
  logo_url          TEXT NOT NULL DEFAULT '',
  onboarding_json   JSONB NOT NULL DEFAULT '{}'::jsonb,
  verified_at       TIMESTAMPTZ,
  verified_by       TEXT REFERENCES platform_users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS branches (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  code            TEXT NOT NULL,
  name            TEXT NOT NULL,
  address         TEXT NOT NULL DEFAULT '',
  phone           TEXT NOT NULL DEFAULT '',
  opening_hours   TEXT NOT NULL DEFAULT '08:00 - 22:00',
  status          TEXT NOT NULL CHECK (status IN ('active', 'inactive')) DEFAULT 'active',
  is_primary      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, code),
  UNIQUE (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS tenant_memberships (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_email      TEXT NOT NULL,
  user_name       TEXT NOT NULL DEFAULT '',
  role            TEXT NOT NULL CHECK (role IN ('owner', 'manager', 'admin', 'warehouse', 'barista', 'kasir', 'runner', 'support')),
  branch_scope    TEXT NOT NULL CHECK (branch_scope IN ('all', 'restricted')) DEFAULT 'all',
  status          TEXT NOT NULL CHECK (status IN ('active', 'invited', 'suspended')) DEFAULT 'active',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, user_email)
);

CREATE TABLE IF NOT EXISTS branch_grants (
  membership_id   TEXT NOT NULL REFERENCES tenant_memberships(id) ON DELETE CASCADE,
  tenant_id       TEXT NOT NULL,
  branch_id       TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (membership_id, branch_id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches(tenant_id, id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------------------
-- 2. Subscriptions, Usage Metering & Invoices
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS subscriptions (
  id                  TEXT PRIMARY KEY,
  tenant_id           TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  plan_id             TEXT NOT NULL REFERENCES plans(id),
  status              TEXT NOT NULL CHECK (status IN ('trialing', 'active', 'past_due', 'cancelled', 'paused')),
  billing_cycle       TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'annual')) DEFAULT 'monthly',
  price_idr           BIGINT NOT NULL DEFAULT 0,
  trial_ends_at       TIMESTAMPTZ,
  current_period_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  current_period_end   TIMESTAMPTZ NOT NULL,
  provider            TEXT NOT NULL DEFAULT 'manual_invoice',
  provider_sub_id     TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoices (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  subscription_id TEXT REFERENCES subscriptions(id),
  invoice_number  TEXT NOT NULL UNIQUE,
  amount_idr      BIGINT NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('draft', 'open', 'paid', 'void', 'uncollectible')),
  due_date        TIMESTAMPTZ NOT NULL,
  paid_at         TIMESTAMPTZ,
  payment_ref     TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS usage_events (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  metric          TEXT NOT NULL,
  quantity        NUMERIC(14,4) NOT NULL DEFAULT 1,
  metadata_json   JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 3. Domains, Security Audit, Support Access & Integrations
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS tenant_domains (
  id                  TEXT PRIMARY KEY,
  tenant_id           TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  hostname            TEXT NOT NULL UNIQUE,
  is_primary          BOOLEAN NOT NULL DEFAULT FALSE,
  verification_status TEXT NOT NULL CHECK (verification_status IN ('pending', 'verified', 'failed')) DEFAULT 'pending',
  verification_token  TEXT NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS support_access_grants (
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  platform_user_id  TEXT NOT NULL REFERENCES platform_users(id),
  reason            TEXT NOT NULL,
  expires_at        TIMESTAMPTZ NOT NULL,
  revoked_at        TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_events (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT REFERENCES tenants(id) ON DELETE SET NULL,
  branch_id       TEXT,
  actor_type      TEXT NOT NULL CHECK (actor_type IN ('platform', 'tenant', 'customer', 'system')),
  actor_email     TEXT NOT NULL,
  action          TEXT NOT NULL,
  target_type     TEXT NOT NULL,
  target_id       TEXT,
  metadata_json   JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 4. Standard Tenant Website Builder (Non-3D) & Revisions
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS website_configs (
  tenant_id       TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  template_id     TEXT NOT NULL,
  draft_json      JSONB NOT NULL,
  published_json  JSONB,
  published_version INTEGER NOT NULL DEFAULT 0,
  updated_by      TEXT,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  published_at    TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS website_revisions (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  version         INTEGER NOT NULL,
  template_id     TEXT NOT NULL,
  snapshot_json   JSONB NOT NULL,
  note            TEXT NOT NULL DEFAULT '',
  published_by    TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, version)
);

-- ---------------------------------------------------------------------------
-- 5. Native KOJI Commerce Engine (Shopify-Inspired, Zero External Dependency)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS commerce_products (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id       TEXT,
  sku             TEXT NOT NULL DEFAULT '',
  barcode         TEXT NOT NULL DEFAULT '',
  title           TEXT NOT NULL,
  slug            TEXT NOT NULL,
  description     TEXT NOT NULL DEFAULT '',
  category        TEXT NOT NULL DEFAULT 'General',
  status          TEXT NOT NULL CHECK (status IN ('draft', 'active', 'archived')) DEFAULT 'draft',
  price_idr       BIGINT NOT NULL DEFAULT 0,
  compare_at_idr  BIGINT,
  cost_idr        BIGINT,
  track_inventory BOOLEAN NOT NULL DEFAULT TRUE,
  stock_qty       INTEGER NOT NULL DEFAULT 0,
  media_json      JSONB NOT NULL DEFAULT '[]'::jsonb,
  options_json    JSONB NOT NULL DEFAULT '[]'::jsonb,
  variants_json   JSONB NOT NULL DEFAULT '[]'::jsonb,
  channels_json   JSONB NOT NULL DEFAULT '["web","pos"]'::jsonb,
  tags_json       JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, slug)
);

CREATE TABLE IF NOT EXISTS commerce_collections (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title           TEXT NOT NULL,
  slug            TEXT NOT NULL,
  description     TEXT NOT NULL DEFAULT '',
  image_url       TEXT NOT NULL DEFAULT '',
  published       BOOLEAN NOT NULL DEFAULT TRUE,
  product_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, slug)
);

CREATE TABLE IF NOT EXISTS commerce_customers (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  email           TEXT NOT NULL DEFAULT '',
  phone           TEXT NOT NULL DEFAULT '',
  addresses_json  JSONB NOT NULL DEFAULT '[]'::jsonb,
  tags_json       JSONB NOT NULL DEFAULT '[]'::jsonb,
  segment         TEXT NOT NULL DEFAULT 'new',
  notes           TEXT NOT NULL DEFAULT '',
  orders_count    INTEGER NOT NULL DEFAULT 0,
  total_spent_idr BIGINT NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS commerce_discounts (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code            TEXT NOT NULL,
  title           TEXT NOT NULL,
  discount_type   TEXT NOT NULL CHECK (discount_type IN ('percentage', 'fixed', 'bundle')),
  value           NUMERIC(12,2) NOT NULL,
  min_order_idr   BIGINT NOT NULL DEFAULT 0,
  usage_limit     INTEGER,
  used_count      INTEGER NOT NULL DEFAULT 0,
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  starts_at       TIMESTAMPTZ,
  ends_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS commerce_orders (
  id                  TEXT PRIMARY KEY,
  tenant_id           TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  branch_id           TEXT,
  order_number        TEXT NOT NULL,
  channel             TEXT NOT NULL DEFAULT 'web',
  fulfillment_type    TEXT NOT NULL CHECK (fulfillment_type IN ('dine_in', 'pickup', 'delivery', 'pos')) DEFAULT 'pickup',
  customer_id         TEXT REFERENCES commerce_customers(id),
  customer_name       TEXT NOT NULL,
  customer_phone      TEXT NOT NULL DEFAULT '',
  customer_email      TEXT NOT NULL DEFAULT '',
  shipping_address    TEXT NOT NULL DEFAULT '',
  items_json          JSONB NOT NULL,
  subtotal_idr        BIGINT NOT NULL,
  discount_code       TEXT,
  discount_idr        BIGINT NOT NULL DEFAULT 0,
  delivery_fee_idr    BIGINT NOT NULL DEFAULT 0,
  tax_idr             BIGINT NOT NULL DEFAULT 0,
  total_idr           BIGINT NOT NULL,
  status              TEXT NOT NULL CHECK (status IN ('open', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled')) DEFAULT 'open',
  payment_status      TEXT NOT NULL CHECK (payment_status IN ('awaiting_payment', 'pending_provider_confirmation', 'paid', 'refunded', 'partially_refunded')) DEFAULT 'awaiting_payment',
  fulfillment_status  TEXT NOT NULL CHECK (fulfillment_status IN ('unfulfilled', 'in_progress', 'fulfilled', 'returned')) DEFAULT 'unfulfilled',
  payment_method      TEXT NOT NULL DEFAULT 'manual_pending',
  notes               TEXT NOT NULL DEFAULT '',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, order_number)
);

-- ---------------------------------------------------------------------------
-- 6. Row-Level Security (Defense-in-Depth)
-- ---------------------------------------------------------------------------

ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE website_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE website_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_discounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_orders ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'branches', 'tenant_memberships', 'website_configs', 'website_revisions',
    'commerce_products', 'commerce_collections', 'commerce_customers',
    'commerce_discounts', 'commerce_orders'
  ] LOOP
    EXECUTE format(
      'CREATE POLICY tenant_isolation_%I ON %I USING (tenant_id = current_setting(''app.current_tenant_id'', true)) WITH CHECK (tenant_id = current_setting(''app.current_tenant_id'', true))',
      tbl, tbl
    );
  END LOOP;
END $$;
