-- ============================================================================
-- KOJI PLATFORM — PUBLIC COMMERCE, DISCOVERY, STOREFRONT BUILDER & PAYMENTS (007)
-- Single Source of Truth: references existing `tenants`, `products`, `ops_orders`
-- Enforces UUID/TEXT keys, tenant_id ownership, indexes, and FORCE RLS.
-- ============================================================================

-- 1. Storefront Discovery Index & Superadmin Governance Controls
CREATE TABLE IF NOT EXISTS storefront_discovery_profiles (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  brand_name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  cuisine_category TEXT NOT NULL DEFAULT 'Cafe & Coffee',
  city TEXT NOT NULL DEFAULT '',
  area TEXT NOT NULL DEFAULT '',
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  logo_url TEXT,
  banner_url TEXT,
  primary_color TEXT NOT NULL DEFAULT '#E85B19',
  is_published BOOLEAN NOT NULL DEFAULT false,
  is_listed_in_discovery BOOLEAN NOT NULL DEFAULT false,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  is_open_now BOOLEAN NOT NULL DEFAULT true,
  popularity_score INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_discovery_listed ON storefront_discovery_profiles (is_published, is_listed_in_discovery, is_featured DESC);
CREATE INDEX IF NOT EXISTS idx_discovery_category_city ON storefront_discovery_profiles (cuisine_category, city);

-- 2. Storefront Builder Draft & Immutable Version History
CREATE TABLE IF NOT EXISTS storefront_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'published', 'archived')),
  branding JSONB NOT NULL DEFAULT '{}'::jsonb,
  seo JSONB NOT NULL DEFAULT '{}'::jsonb,
  opening_hours JSONB NOT NULL DEFAULT '{}'::jsonb,
  sections JSONB NOT NULL DEFAULT '[]'::jsonb,
  commerce_settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  published_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at TIMESTAMPTZ,
  UNIQUE (tenant_id, version_number)
);
CREATE INDEX IF NOT EXISTS idx_storefront_versions_tenant_status ON storefront_versions (tenant_id, status, version_number DESC);

-- 3. Tenant-Scoped Delivery Zones
CREATE TABLE IF NOT EXISTS commerce_delivery_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  max_distance_km DOUBLE PRECISION NOT NULL DEFAULT 5 CHECK (max_distance_km > 0),
  fee_idr BIGINT NOT NULL DEFAULT 0 CHECK (fee_idr >= 0),
  min_order_idr BIGINT NOT NULL DEFAULT 0 CHECK (min_order_idr >= 0),
  eta_minutes INTEGER NOT NULL DEFAULT 30 CHECK (eta_minutes > 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Tenant-Scoped Vouchers & Promotions
CREATE TABLE IF NOT EXISTS commerce_vouchers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('fixed', 'percent')),
  discount_value BIGINT NOT NULL CHECK (discount_value > 0),
  max_discount_idr BIGINT,
  min_order_idr BIGINT NOT NULL DEFAULT 0 CHECK (min_order_idr >= 0),
  usage_limit INTEGER,
  usage_count INTEGER NOT NULL DEFAULT 0 CHECK (usage_count >= 0),
  is_public BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

-- 5. Commerce Carts (STRICT: 1 Cart = 1 Tenant)
CREATE TABLE IF NOT EXISTS commerce_carts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id TEXT,
  session_token_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'converted', 'abandoned', 'expired')),
  fulfillment_mode TEXT NOT NULL DEFAULT 'takeaway'
    CHECK (fulfillment_mode IN ('dine_in', 'takeaway', 'pickup', 'delivery', 'scheduled', 'preorder')),
  delivery_zone_id UUID REFERENCES commerce_delivery_zones(id) ON DELETE SET NULL,
  table_code TEXT,
  scheduled_at TIMESTAMPTZ,
  voucher_code TEXT,
  notes TEXT NOT NULL DEFAULT '',
  currency TEXT NOT NULL DEFAULT 'IDR',
  subtotal_idr BIGINT NOT NULL DEFAULT 0 CHECK (subtotal_idr >= 0),
  discount_idr BIGINT NOT NULL DEFAULT 0 CHECK (discount_idr >= 0),
  tax_idr BIGINT NOT NULL DEFAULT 0 CHECK (tax_idr >= 0),
  service_fee_idr BIGINT NOT NULL DEFAULT 0 CHECK (service_fee_idr >= 0),
  delivery_fee_idr BIGINT NOT NULL DEFAULT 0 CHECK (delivery_fee_idr >= 0),
  grand_total_idr BIGINT NOT NULL DEFAULT 0 CHECK (grand_total_idr >= 0),
  converted_order_id TEXT REFERENCES ops_orders(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_commerce_carts_tenant_status ON commerce_carts (tenant_id, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS commerce_cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  cart_id UUID NOT NULL REFERENCES commerce_carts(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  product_name_snapshot TEXT NOT NULL,
  unit_price_idr BIGINT NOT NULL CHECK (unit_price_idr >= 0),
  modifier_delta_idr BIGINT NOT NULL DEFAULT 0,
  selected_options JSONB NOT NULL DEFAULT '[]'::jsonb,
  quantity INTEGER NOT NULL CHECK (quantity > 0 AND quantity <= 99),
  note TEXT NOT NULL DEFAULT '',
  line_total_idr BIGINT NOT NULL CHECK (line_total_idr >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cart_items_cart ON commerce_cart_items (tenant_id, cart_id);

-- 6. Payment Attempts & Immutable Payment Event Log (Idempotent + Webhook-Ready)
CREATE TABLE IF NOT EXISTS commerce_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  order_id TEXT NOT NULL REFERENCES ops_orders(id) ON DELETE RESTRICT,
  cart_id UUID REFERENCES commerce_carts(id) ON DELETE SET NULL,
  provider TEXT NOT NULL CHECK (provider IN ('cash', 'manual_transfer', 'qris', 'gateway_sandbox', 'gateway_live')),
  method TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending'
    CHECK (status IN ('Pending', 'Processing', 'Paid', 'Failed', 'Expired', 'Cancelled', 'Refunded')),
  amount_idr BIGINT NOT NULL CHECK (amount_idr >= 0),
  refunded_amount_idr BIGINT NOT NULL DEFAULT 0 CHECK (refunded_amount_idr >= 0),
  currency TEXT NOT NULL DEFAULT 'IDR',
  idempotency_key TEXT NOT NULL,
  external_ref TEXT,
  is_sandbox BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_commerce_payments_order ON commerce_payments (tenant_id, order_id);

CREATE TABLE IF NOT EXISTS commerce_payment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  payment_id UUID NOT NULL REFERENCES commerce_payments(id) ON DELETE RESTRICT,
  event_key TEXT NOT NULL,
  event_type TEXT NOT NULL,
  previous_status TEXT,
  next_status TEXT,
  actor TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, event_key)
);

-- 7. Customer Account Enhancements: Address Book & Favorites
CREATE TABLE IF NOT EXISTS customer_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL,
  label TEXT NOT NULL,
  recipient_name TEXT NOT NULL,
  recipient_phone TEXT NOT NULL,
  full_address TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_customer_addresses_owner ON customer_addresses (tenant_id, customer_id);

CREATE TABLE IF NOT EXISTS customer_favorites (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, customer_id, product_id)
);

-- 8. Enforce ENABLE + FORCE ROW LEVEL SECURITY across all new tenant-owned tables
DO $$
DECLARE
  tbl TEXT;
  pol TEXT;
BEGIN
  FOR tbl IN
    SELECT unnest(ARRAY[
      'storefront_discovery_profiles',
      'storefront_versions',
      'commerce_delivery_zones',
      'commerce_vouchers',
      'commerce_carts',
      'commerce_cart_items',
      'commerce_payments',
      'commerce_payment_events',
      'customer_addresses',
      'customer_favorites'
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
