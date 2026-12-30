-- ============================================================================
-- KOJI PLATFORM — COMMERCE LOYALTY LEDGER & ORDER FEEDBACK (009)
-- Additive PostgreSQL migration with strict tenant_id ownership & FORCE RLS.
-- ============================================================================

-- 1. Idempotent Customer Loyalty Ledger (auto-credited on Completed orders)
CREATE TABLE IF NOT EXISTS commerce_loyalty_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  customer_id TEXT NOT NULL,
  order_id TEXT REFERENCES ops_orders(id) ON DELETE SET NULL,
  points_delta INTEGER NOT NULL,
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_loyalty_order_reason
  ON commerce_loyalty_ledger (tenant_id, order_id, reason)
  WHERE order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_loyalty_ledger_customer
  ON commerce_loyalty_ledger (tenant_id, customer_id, created_at DESC);

-- 2. Post-Order Customer Rating & Feedback (1 rating per order)
CREATE TABLE IF NOT EXISTS commerce_order_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES ops_orders(id) ON DELETE CASCADE,
  order_number TEXT NOT NULL,
  customer_name TEXT NOT NULL DEFAULT 'Customer',
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, order_id)
);
CREATE INDEX IF NOT EXISTS idx_order_feedback_tenant
  ON commerce_order_feedback (tenant_id, created_at DESC);

-- 3. Enforce ENABLE + FORCE ROW LEVEL SECURITY
DO $$
DECLARE
  tbl TEXT;
  pol TEXT;
BEGIN
  FOR tbl IN
    SELECT unnest(ARRAY['commerce_loyalty_ledger', 'commerce_order_feedback'])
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
