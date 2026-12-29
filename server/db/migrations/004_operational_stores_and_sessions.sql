-- ============================================================================
-- KOJI PLATFORM — OPERATIONAL, ERP, CRM, CHAT & SESSION PERSISTENCE (004)
-- Completes authoritative PostgreSQL schema coverage for all legacy JSON stores
-- with strict tenant_id scoping, indexes, and idempotent Row-Level Security.
-- ============================================================================

-- 1. Durable Session Revocation Ledgers (Staff & Customer Members)
CREATE TABLE IF NOT EXISTS revoked_session_tokens (
  token_hash TEXT PRIMARY KEY,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('staff', 'member')),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires ON revoked_session_tokens (expires_at);

-- 2. Tenant CMS / Site Configuration Snapshot
CREATE TABLE IF NOT EXISTS tenant_site_configs (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Operational Orders & Group Orders
CREATE TABLE IF NOT EXISTS ops_orders (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  branch_id UUID REFERENCES branches(id) ON DELETE SET NULL,
  order_number TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL DEFAULT '',
  order_type TEXT NOT NULL CHECK (order_type IN ('Dine In', 'Takeaway', 'Delivery')),
  order_channel TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'preparing', 'ready', 'completed', 'cancelled')),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('unpaid', 'waiting_payment', 'pending_verification', 'paid', 'refunded')),
  payment_method TEXT NOT NULL DEFAULT 'QRIS',
  payment_ref TEXT NOT NULL,
  subtotal_idr BIGINT NOT NULL DEFAULT 0 CHECK (subtotal_idr >= 0),
  discount_idr BIGINT NOT NULL DEFAULT 0 CHECK (discount_idr >= 0),
  total_idr BIGINT NOT NULL DEFAULT 0 CHECK (total_idr >= 0),
  stock_decremented BOOLEAN NOT NULL DEFAULT false,
  stock_restored BOOLEAN NOT NULL DEFAULT false,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, order_number)
);

CREATE TABLE IF NOT EXISTS group_orders (
  code TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  host_token_hash TEXT,
  group_name TEXT NOT NULL,
  host_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'CheckedOut')),
  order_id TEXT REFERENCES ops_orders(id) ON DELETE SET NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. POS Shift Registers & Operational Collections
CREATE TABLE IF NOT EXISTS backoffice_shifts (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('open', 'closed')),
  opened_by TEXT NOT NULL,
  opened_at TIMESTAMPTZ NOT NULL,
  opening_cash_idr BIGINT NOT NULL DEFAULT 0 CHECK (opening_cash_idr >= 0),
  closed_by TEXT,
  closed_at TIMESTAMPTZ,
  actual_cash_idr BIGINT,
  expected_cash_idr BIGINT,
  discrepancy_idr BIGINT,
  summary JSONB,
  cash_movements JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS backoffice_collections (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  collection_name TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, collection_name)
);

-- 5. ERP: Employees, Payroll, Cashbook, Procurement & Audits
CREATE TABLE IF NOT EXISTS erp_employees (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  staff_id TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL,
  division TEXT NOT NULL DEFAULT 'Operations',
  employment_status TEXT NOT NULL DEFAULT 'kontrak',
  base_salary_idr BIGINT NOT NULL DEFAULT 0 CHECK (base_salary_idr >= 0),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, staff_id)
);

CREATE TABLE IF NOT EXISTS erp_payroll_slips (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  period_key TEXT NOT NULL,
  staff_id TEXT NOT NULL,
  net_salary_idr BIGINT NOT NULL DEFAULT 0 CHECK (net_salary_idr >= 0),
  status TEXT NOT NULL CHECK (status IN ('draft', 'approved', 'paid')),
  cashbook_entry_id TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS erp_cashbook_entries (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  date_key TEXT NOT NULL,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('in', 'out')),
  category TEXT NOT NULL,
  amount_idr BIGINT NOT NULL CHECK (amount_idr >= 0),
  description TEXT NOT NULL,
  reference_type TEXT,
  reference_id TEXT,
  approval_status TEXT NOT NULL DEFAULT 'approved' CHECK (approval_status IN ('approved', 'pending', 'rejected')),
  is_reversed BOOLEAN NOT NULL DEFAULT false,
  reversal_of_id TEXT REFERENCES erp_cashbook_entries(id) ON DELETE RESTRICT,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_erp_cashbook_ref
  ON erp_cashbook_entries (tenant_id, reference_type, reference_id)
  WHERE reference_type IS NOT NULL AND reference_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS erp_purchase_orders (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  po_number TEXT NOT NULL,
  supplier_name TEXT NOT NULL,
  total_amount_idr BIGINT NOT NULL DEFAULT 0 CHECK (total_amount_idr >= 0),
  status TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, po_number)
);

-- 6. CRM Members, Order Chat, Knowledge Base & Notifications
CREATE TABLE IF NOT EXISTS crm_members (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  member_code TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  firebase_uid TEXT,
  points INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
  lifetime_points INTEGER NOT NULL DEFAULT 0 CHECK (lifetime_points >= 0),
  tier TEXT NOT NULL DEFAULT 'Seed',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, member_code)
);

CREATE TABLE IF NOT EXISTS order_chat_messages (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL,
  client_msg_id TEXT NOT NULL,
  sender_uid TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('customer', 'staff')),
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'delivered',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, order_id, client_msg_id)
);

CREATE TABLE IF NOT EXISTS knowledge_articles (
  id TEXT PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  access_level TEXT NOT NULL DEFAULT 'public',
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notification_configs (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  templates JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_ops_orders_tenant_created ON ops_orders (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_backoffice_shifts_tenant_status ON backoffice_shifts (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_erp_cashbook_tenant_date ON erp_cashbook_entries (tenant_id, date_key DESC);
CREATE INDEX IF NOT EXISTS idx_crm_members_tenant_email ON crm_members (tenant_id, lower(email));
CREATE INDEX IF NOT EXISTS idx_order_chat_tenant_order ON order_chat_messages (tenant_id, order_id, created_at);

-- Enforce Row-Level Security (RLS) on all tenant-owned tables (idempotent)
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      ('tenant_site_configs', 'tenant_isolation_tenant_site_configs'),
      ('ops_orders', 'tenant_isolation_ops_orders'),
      ('group_orders', 'tenant_isolation_group_orders'),
      ('backoffice_shifts', 'tenant_isolation_backoffice_shifts'),
      ('backoffice_collections', 'tenant_isolation_backoffice_collections'),
      ('erp_employees', 'tenant_isolation_erp_employees'),
      ('erp_payroll_slips', 'tenant_isolation_erp_payroll_slips'),
      ('erp_cashbook_entries', 'tenant_isolation_erp_cashbook_entries'),
      ('erp_purchase_orders', 'tenant_isolation_erp_purchase_orders'),
      ('crm_members', 'tenant_isolation_crm_members'),
      ('order_chat_messages', 'tenant_isolation_order_chat_messages'),
      ('knowledge_articles', 'tenant_isolation_knowledge_articles'),
      ('notification_configs', 'tenant_isolation_notification_configs')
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
