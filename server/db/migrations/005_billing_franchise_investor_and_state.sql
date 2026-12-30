-- ============================================================================
-- KOJI PLATFORM — BILLING, FRANCHISE, INVESTOR & AUTHORITATIVE STORE LAYER (005)
-- Completes relational schema for Subscription Billing, Dunning, Franchise
-- Royalties, PII-safe Investor Portal, and authoritative PG store persistence.
-- ============================================================================

-- 1. Subscription Billing & Dunning Ledger
CREATE TABLE IF NOT EXISTS billing_subscriptions (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  plan_code TEXT NOT NULL CHECK (plan_code IN ('starter', 'growth', 'scale', 'enterprise')),
  status TEXT NOT NULL CHECK (status IN ('trial', 'active', 'past_due', 'grace_period', 'suspended', 'cancelled')),
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'annual')),
  outlet_count INTEGER NOT NULL DEFAULT 1 CHECK (outlet_count >= 1),
  base_amount_idr BIGINT NOT NULL DEFAULT 0 CHECK (base_amount_idr >= 0),
  currency TEXT NOT NULL DEFAULT 'IDR',
  current_period_start TIMESTAMPTZ NOT NULL,
  current_period_end TIMESTAMPTZ NOT NULL,
  grace_until TIMESTAMPTZ,
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id)
);

CREATE TABLE IF NOT EXISTS billing_invoices (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  subscription_id TEXT NOT NULL,
  period_label TEXT NOT NULL,
  subtotal_idr BIGINT NOT NULL CHECK (subtotal_idr >= 0),
  tax_idr BIGINT NOT NULL CHECK (tax_idr >= 0),
  total_idr BIGINT NOT NULL CHECK (total_idr >= 0),
  status TEXT NOT NULL CHECK (status IN ('draft', 'issued', 'paid', 'overdue', 'void')),
  due_date DATE NOT NULL,
  paid_at TIMESTAMPTZ,
  payment_channel TEXT,
  payment_provider_ref TEXT,
  dunning_stage SMALLINT NOT NULL DEFAULT 0 CHECK (dunning_stage BETWEEN 0 AND 3),
  dunning_log JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_billing_invoice_tenant_period
  ON billing_invoices (tenant_id, period_label)
  WHERE status <> 'void';

-- 2. Franchise Agreements & Deterministic Royalty Statements
CREATE TABLE IF NOT EXISTS franchise_agreements (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  franchisee_name TEXT NOT NULL,
  outlet_name TEXT NOT NULL,
  brand_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'pending_review', 'suspended', 'terminated')),
  royalty_rate_pct DOUBLE PRECISION NOT NULL CHECK (royalty_rate_pct BETWEEN 0 AND 50),
  marketing_fee_pct DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (marketing_fee_pct BETWEEN 0 AND 25),
  fixed_monthly_fee_idr BIGINT NOT NULL DEFAULT 0 CHECK (fixed_monthly_fee_idr >= 0),
  compliance_score SMALLINT NOT NULL DEFAULT 95 CHECK (compliance_score BETWEEN 0 AND 100),
  version INTEGER NOT NULL DEFAULT 1,
  effective_from DATE NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS franchise_royalty_statements (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  agreement_id TEXT NOT NULL REFERENCES franchise_agreements(id) ON DELETE RESTRICT,
  period_key TEXT NOT NULL,
  gross_revenue_idr BIGINT NOT NULL CHECK (gross_revenue_idr >= 0),
  royalty_fee_idr BIGINT NOT NULL CHECK (royalty_fee_idr >= 0),
  marketing_fee_idr BIGINT NOT NULL CHECK (marketing_fee_idr >= 0),
  fixed_fee_idr BIGINT NOT NULL CHECK (fixed_fee_idr >= 0),
  total_due_idr BIGINT NOT NULL CHECK (total_due_idr >= 0),
  status TEXT NOT NULL CHECK (status IN ('issued', 'paid', 'overdue')),
  agreement_version INTEGER NOT NULL DEFAULT 1,
  calculated_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at TIMESTAMPTZ,
  UNIQUE (tenant_id, agreement_id, period_key)
);

-- 3. Curated PII-Safe Investor Documents & Updates
CREATE TABLE IF NOT EXISTS investor_documents (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('financial_summary', 'board_pack', 'audit_report', 'growth_update')),
  period_label TEXT NOT NULL,
  summary TEXT NOT NULL,
  share_token TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  published_by TEXT NOT NULL,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS investor_updates (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  headline TEXT NOT NULL,
  highlights JSONB NOT NULL DEFAULT '[]'::jsonb,
  published_by TEXT NOT NULL,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Authoritative PostgreSQL Document Repository Table (replaces local JSON files when DATABASE_URL is set)
CREATE TABLE IF NOT EXISTS app_store_documents (
  store_key TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_billing_invoices_tenant_status ON billing_invoices (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_franchise_agreements_tenant ON franchise_agreements (tenant_id);
CREATE INDEX IF NOT EXISTS idx_royalty_statements_tenant_period ON franchise_royalty_statements (tenant_id, period_key);
CREATE INDEX IF NOT EXISTS idx_investor_docs_tenant ON investor_documents (tenant_id, published_at DESC);

-- Enforce Row-Level Security (RLS) on tenant-owned tables (idempotent)
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      ('billing_subscriptions', 'tenant_isolation_billing_subscriptions'),
      ('billing_invoices', 'tenant_isolation_billing_invoices'),
      ('franchise_agreements', 'tenant_isolation_franchise_agreements'),
      ('franchise_royalty_statements', 'tenant_isolation_franchise_royalty_statements'),
      ('investor_documents', 'tenant_isolation_investor_documents'),
      ('investor_updates', 'tenant_isolation_investor_updates')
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
