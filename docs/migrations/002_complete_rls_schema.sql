-- KOJI SaaS Platform — Complete PostgreSQL 16+ Multi-Tenant RLS Reconciliation
-- Migration: 002_complete_rls_schema.sql (run AFTER 001_multi_tenant_schema.sql)
-- Reconciles all tables added in Passes 2-6 (identity, storage, legacy KV,
-- webhooks, double-entry finance, stock ledger, returns, CRM, inbox saved replies,
-- durable automations, hospitality, transactional outbox, KDS, split tenders, BOM).

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at BIGINT NOT NULL
);

-- 1. Identity, Invitations, Password Reset & Session Revocation
CREATE TABLE IF NOT EXISTS tenant_staff_accounts (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','approved','rejected','suspended')) DEFAULT 'approved',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  UNIQUE (tenant_id, email)
);

CREATE TABLE IF NOT EXISTS tenant_invitations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL,
  branch_scope TEXT NOT NULL CHECK (branch_scope IN ('all','restricted')) DEFAULT 'all',
  branch_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  token_hash TEXT NOT NULL UNIQUE,
  invited_by TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  accepted_at BIGINT,
  revoked_at BIGINT,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at BIGINT NOT NULL,
  used_at BIGINT,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS revoked_sessions (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE SET NULL,
  revoked_before BIGINT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  revoked_by TEXT NOT NULL,
  created_at BIGINT NOT NULL
);

-- 2. Tenant-Isolated File Storage
CREATE TABLE IF NOT EXISTS tenant_files (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id TEXT,
  kind TEXT NOT NULL,
  visibility TEXT NOT NULL CHECK (visibility IN ('public','private')),
  storage_key TEXT NOT NULL,
  mime TEXT NOT NULL,
  size_bytes BIGINT NOT NULL,
  sha256 TEXT NOT NULL,
  original_name TEXT NOT NULL DEFAULT '',
  uploaded_by TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  deleted_at BIGINT
);

-- 3. Legacy KV Tenant Docs & Migration Snapshots
CREATE TABLE IF NOT EXISTS tenant_kv_docs (
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  doc_key TEXT NOT NULL,
  data_json JSONB NOT NULL,
  updated_at BIGINT NOT NULL,
  updated_by TEXT,
  PRIMARY KEY (tenant_id, doc_key)
);

CREATE TABLE IF NOT EXISTS legacy_migration_runs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('dry_run','completed','rolled_back')),
  backup_dir TEXT NOT NULL,
  migrated_keys_json JSONB NOT NULL,
  skipped_keys_json JSONB NOT NULL,
  checksum_json JSONB NOT NULL,
  created_at BIGINT NOT NULL,
  rolled_back_at BIGINT
);

CREATE TABLE IF NOT EXISTS legacy_migration_snapshots (
  migration_id TEXT NOT NULL REFERENCES legacy_migration_runs(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL,
  doc_key TEXT NOT NULL,
  previous_json JSONB,
  PRIMARY KEY (migration_id, doc_key)
);

-- 4. Webhooks & API Keys
CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL,
  tenant_id TEXT,
  event_type TEXT NOT NULL,
  reference_id TEXT NOT NULL DEFAULT '',
  payload_json JSONB NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('processed','ignored','failed')) DEFAULT 'processed',
  created_at BIGINT NOT NULL,
  UNIQUE (provider, event_id)
);

CREATE TABLE IF NOT EXISTS webhooks (
  id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  target_url TEXT NOT NULL,
  events_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  secret_hash TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS api_keys (
  id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  scopes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  revoked_at BIGINT,
  created_by TEXT NOT NULL,
  created_at BIGINT NOT NULL
);

-- 5. Website Builder Extensions
CREATE TABLE IF NOT EXISTS website_blog_posts (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  cover_image TEXT NOT NULL DEFAULT '',
  author_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('draft','published')) DEFAULT 'draft',
  published_at BIGINT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  UNIQUE (tenant_id, slug)
);

CREATE TABLE IF NOT EXISTS website_faqs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS website_reservations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id TEXT,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_email TEXT NOT NULL DEFAULT '',
  party_size INTEGER NOT NULL DEFAULT 2,
  reserved_for TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('pending','confirmed','seated','cancelled','completed')) DEFAULT 'pending',
  created_at BIGINT NOT NULL
);

-- 6. Commerce Extensions
CREATE TABLE IF NOT EXISTS commerce_payment_configs (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'none',
  enabled_methods_json JSONB NOT NULL DEFAULT '["cash_on_pickup","bank_transfer_manual"]'::jsonb,
  delivery_flat_fee_idr BIGINT NOT NULL DEFAULT 12000,
  free_delivery_min_idr BIGINT NOT NULL DEFAULT 100000,
  pickup_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  delivery_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  bank_instructions TEXT NOT NULL DEFAULT '',
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS commerce_order_events (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES commerce_orders(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  message TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS commerce_returns (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES commerce_orders(id) ON DELETE CASCADE,
  return_type TEXT NOT NULL CHECK (return_type IN ('return','exchange')),
  items_json JSONB NOT NULL,
  refund_idr BIGINT NOT NULL DEFAULT 0,
  restocked BOOLEAN NOT NULL DEFAULT TRUE,
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('requested','approved','completed','rejected')) DEFAULT 'completed',
  created_by TEXT NOT NULL,
  created_at BIGINT NOT NULL
);

-- 7. Inbox, AI, Hospitality
CREATE TABLE IF NOT EXISTS channel_connections (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  channel TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'not_configured',
  display_name TEXT NOT NULL DEFAULT '',
  config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at BIGINT NOT NULL,
  UNIQUE (tenant_id, channel)
);

CREATE TABLE IF NOT EXISTS inbox_conversations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id TEXT,
  channel TEXT NOT NULL,
  customer_id TEXT,
  customer_name TEXT NOT NULL,
  customer_contact TEXT NOT NULL DEFAULT '',
  order_id TEXT,
  subject TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  priority TEXT NOT NULL DEFAULT 'normal',
  assigned_to TEXT,
  sla_due_at BIGINT,
  ai_handoff BOOLEAN NOT NULL DEFAULT FALSE,
  tags_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_message_preview TEXT NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS inbox_messages (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  conversation_id TEXT NOT NULL REFERENCES inbox_conversations(id) ON DELETE CASCADE,
  sender_type TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  body TEXT NOT NULL,
  is_internal_note BOOLEAN NOT NULL DEFAULT FALSE,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS inbox_saved_replies (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  shortcode TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  UNIQUE (tenant_id, shortcode)
);

CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  assistant_type TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  estimated_cost_idr BIGINT NOT NULL DEFAULT 0,
  actor_email TEXT NOT NULL,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_approval_requests (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id TEXT,
  action_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  requested_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  reviewed_by TEXT,
  reviewed_at BIGINT,
  review_note TEXT NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS hospitality_rooms (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id TEXT,
  room_number TEXT NOT NULL,
  room_type TEXT NOT NULL,
  nightly_rate_idr BIGINT NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 2,
  status TEXT NOT NULL DEFAULT 'available',
  amenities_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at BIGINT NOT NULL,
  UNIQUE (tenant_id, room_number)
);

CREATE TABLE IF NOT EXISTS hospitality_reservations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id TEXT,
  room_id TEXT NOT NULL REFERENCES hospitality_rooms(id) ON DELETE CASCADE,
  guest_name TEXT NOT NULL,
  guest_phone TEXT NOT NULL,
  check_in TEXT NOT NULL,
  check_out TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'reserved',
  total_idr BIGINT NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL
);

-- 8. Double-Entry Finance, Stock Ledger, CRM & Automations
CREATE TABLE IF NOT EXISTS finance_accounts (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('asset','liability','equity','revenue','cogs','expense')),
  created_at BIGINT NOT NULL,
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS finance_journal_entries (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id TEXT,
  entry_number TEXT NOT NULL,
  reference_type TEXT NOT NULL DEFAULT 'manual',
  reference_id TEXT,
  memo TEXT NOT NULL DEFAULT '',
  posted_by TEXT NOT NULL,
  posted_at BIGINT NOT NULL,
  UNIQUE (tenant_id, entry_number)
);

CREATE TABLE IF NOT EXISTS finance_journal_lines (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  entry_id TEXT NOT NULL REFERENCES finance_journal_entries(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES finance_accounts(id),
  debit_idr BIGINT NOT NULL DEFAULT 0,
  credit_idr BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS inventory_stock_ledger (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id TEXT,
  product_id TEXT NOT NULL,
  movement_type TEXT NOT NULL,
  qty_delta INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  unit_cost_idr BIGINT NOT NULL DEFAULT 0,
  reference_id TEXT,
  note TEXT NOT NULL DEFAULT '',
  actor_email TEXT NOT NULL,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS crm_activities (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL,
  activity_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS automation_rules (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  trigger_event TEXT NOT NULL,
  condition_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  action_type TEXT NOT NULL,
  action_config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS automation_runs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  rule_id TEXT NOT NULL,
  trigger_event TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  status TEXT NOT NULL,
  result_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  attempts INTEGER NOT NULL DEFAULT 1,
  created_at BIGINT NOT NULL,
  UNIQUE (tenant_id, idempotency_key)
);

-- 9. Transactional Outbox, KDS, POS Tenders & Versioned Recipe BOM
CREATE TABLE IF NOT EXISTS domain_outbox_events (
  event_id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id TEXT,
  aggregate_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  occurred_at BIGINT NOT NULL,
  correlation_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  schema_version TEXT NOT NULL DEFAULT '1.0',
  actor_json JSONB NOT NULL,
  payload_json JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  last_error TEXT,
  processed_at BIGINT,
  UNIQUE (tenant_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS domain_event_deliveries (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES domain_outbox_events(event_id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  subscriber_name TEXT NOT NULL,
  status TEXT NOT NULL,
  error_message TEXT,
  attempts INTEGER NOT NULL DEFAULT 1,
  delivered_at BIGINT NOT NULL,
  UNIQUE (event_id, subscriber_name)
);

CREATE TABLE IF NOT EXISTS kds_tickets (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id TEXT,
  origin_type TEXT NOT NULL CHECK (origin_type IN ('commerce_web','pos')),
  origin_order_id TEXT NOT NULL,
  order_number TEXT NOT NULL,
  fulfillment_type TEXT NOT NULL DEFAULT 'pickup',
  station TEXT NOT NULL DEFAULT 'main',
  status TEXT NOT NULL DEFAULT 'queued',
  payment_status TEXT NOT NULL DEFAULT 'awaiting_payment',
  customer_name TEXT NOT NULL DEFAULT 'Guest',
  items_json JSONB NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT 'normal',
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  UNIQUE (tenant_id, origin_type, origin_order_id)
);

CREATE TABLE IF NOT EXISTS pos_order_tenders (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id TEXT,
  order_id TEXT NOT NULL,
  order_number TEXT NOT NULL,
  tender_method TEXT NOT NULL,
  amount_idr BIGINT NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS inventory_ingredients (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id TEXT,
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  base_unit TEXT NOT NULL CHECK (base_unit IN ('g','kg','ml','l','pcs')),
  stock_qty DOUBLE PRECISION NOT NULL DEFAULT 0,
  unit_cost_idr BIGINT NOT NULL DEFAULT 0,
  low_stock_threshold DOUBLE PRECISION NOT NULL DEFAULT 10,
  updated_at BIGINT NOT NULL,
  UNIQUE (tenant_id, sku)
);

CREATE TABLE IF NOT EXISTS recipe_versions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  variant_label TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL,
  yield_qty DOUBLE PRECISION NOT NULL DEFAULT 1,
  wastage_pct DOUBLE PRECISION NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  components_json JSONB NOT NULL,
  created_by TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  UNIQUE (tenant_id, product_id, variant_label, version)
);

CREATE TABLE IF NOT EXISTS bom_deduction_records (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id TEXT,
  order_id TEXT NOT NULL,
  origin_type TEXT NOT NULL,
  recipe_version_id TEXT NOT NULL,
  ingredient_id TEXT NOT NULL,
  qty_deducted DOUBLE PRECISION NOT NULL,
  unit_cost_idr BIGINT NOT NULL DEFAULT 0,
  cogs_idr BIGINT NOT NULL DEFAULT 0,
  direction TEXT NOT NULL CHECK (direction IN ('deduct','reverse')),
  idempotency_key TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  UNIQUE (tenant_id, idempotency_key)
);

-- 10. Force RLS Policies across ALL tenant-scoped tables
-- Supports:
--   app.current_tenant_id     -> strict single-tenant scope
--   app.is_platform_operator  -> 'true' for audited RAW DIGITAL TECH platform ops
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'branches', 'tenant_memberships', 'website_configs', 'website_revisions',
    'commerce_products', 'commerce_collections', 'commerce_customers',
    'commerce_discounts', 'commerce_orders',
    'tenant_staff_accounts', 'tenant_invitations', 'tenant_files',
    'tenant_kv_docs', 'legacy_migration_runs', 'legacy_migration_snapshots',
    'website_blog_posts', 'website_faqs', 'website_reservations',
    'commerce_payment_configs', 'commerce_order_events', 'commerce_returns',
    'channel_connections', 'inbox_conversations', 'inbox_messages',
    'inbox_saved_replies', 'ai_usage_logs', 'ai_approval_requests',
    'hospitality_rooms', 'hospitality_reservations',
    'finance_accounts', 'finance_journal_entries', 'finance_journal_lines',
    'inventory_stock_ledger', 'crm_activities',
    'automation_rules', 'automation_runs',
    'domain_outbox_events', 'domain_event_deliveries',
    'kds_tickets', 'pos_order_tenders',
    'inventory_ingredients', 'recipe_versions', 'bom_deduction_records'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_%I ON %I', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_%I ON %I USING (current_setting(''app.is_platform_operator'', true) = ''true'' OR tenant_id = current_setting(''app.current_tenant_id'', true)) WITH CHECK (current_setting(''app.is_platform_operator'', true) = ''true'' OR tenant_id = current_setting(''app.current_tenant_id'', true))',
      tbl, tbl
    );
  END LOOP;
END $$;

INSERT INTO schema_migrations (version, applied_at)
VALUES ('002_complete_rls_schema', EXTRACT(EPOCH FROM NOW())::BIGINT * 1000)
ON CONFLICT (version) DO NOTHING;
