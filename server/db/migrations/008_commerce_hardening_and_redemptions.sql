-- ============================================================================
-- KOJI PLATFORM — COMMERCE P0/P1 HARDENING: VOUCHER REDEMPTIONS,
-- TRACKING TOKEN HASHES & SUPERADMIN COMMERCE ENTITLEMENTS (008)
-- ============================================================================

-- 1. Atomic Voucher Redemption Ledger (prevents concurrent race over-redemption)
CREATE TABLE IF NOT EXISTS commerce_voucher_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  voucher_id UUID NOT NULL REFERENCES commerce_vouchers(id) ON DELETE RESTRICT,
  voucher_code TEXT NOT NULL,
  order_id TEXT NOT NULL REFERENCES ops_orders(id) ON DELETE RESTRICT,
  customer_id TEXT,
  discount_idr BIGINT NOT NULL CHECK (discount_idr >= 0),
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, voucher_id, order_id)
);
CREATE INDEX IF NOT EXISTS idx_voucher_redemptions_lookup ON commerce_voucher_redemptions (tenant_id, voucher_id, redeemed_at DESC);

-- 2. Superadmin Backend-Enforced Commerce Entitlement Flags per Tenant
CREATE TABLE IF NOT EXISTS tenant_commerce_entitlements (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  storefront_enabled BOOLEAN NOT NULL DEFAULT true,
  discovery_enabled BOOLEAN NOT NULL DEFAULT true,
  guest_checkout_enabled BOOLEAN NOT NULL DEFAULT true,
  delivery_enabled BOOLEAN NOT NULL DEFAULT true,
  pickup_enabled BOOLEAN NOT NULL DEFAULT true,
  scheduled_order_enabled BOOLEAN NOT NULL DEFAULT true,
  live_chat_enabled BOOLEAN NOT NULL DEFAULT true,
  loyalty_enabled BOOLEAN NOT NULL DEFAULT true,
  updated_by TEXT NOT NULL DEFAULT 'system',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Add tracking_token_hash to ops_orders for IDOR-proof order tracking
ALTER TABLE ops_orders ADD COLUMN IF NOT EXISTS tracking_token_hash TEXT;
CREATE INDEX IF NOT EXISTS idx_ops_orders_tracking_hash ON ops_orders (tenant_id, tracking_token_hash) WHERE tracking_token_hash IS NOT NULL;

-- 4. Enforce ENABLE + FORCE ROW LEVEL SECURITY on new tenant-owned tables
DO $$
DECLARE
  tbl TEXT;
  pol TEXT;
BEGIN
  FOR tbl IN
    SELECT unnest(ARRAY['commerce_voucher_redemptions', 'tenant_commerce_entitlements'])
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
