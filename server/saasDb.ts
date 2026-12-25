import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createAsyncSqliteDb, type AsyncDatabase } from './asyncDb';
import type { DbProvider } from './pgRuntime';

export type TenantStatus = 'pending_verification' | 'onboarding' | 'active' | 'suspended' | 'archived';
export type WebsiteType = 'flagship_3d' | 'standard_builder';
export type PlatformRole = 'super_admin' | 'platform_ops' | 'platform_support' | 'platform_billing';
export type TenantRole = 'owner' | 'manager' | 'admin' | 'warehouse' | 'barista' | 'kasir' | 'runner' | 'support';

export const KOJI_FLAGSHIP_TENANT_ID = 'tenant_koji_space';
export const KOJI_FLAGSHIP_BRANCH_ID = 'branch_koji_griya_shanta';
export const KOJI_FLAGSHIP_SLUG = 'koji-space';

export interface SaasDb {
  db: DatabaseSync;
  asyncDb: AsyncDatabase;
  dbProvider: DbProvider;
  dbPath: string;
  close: () => void;
  transaction: <T>(fn: () => T) => T;
}

export function uid(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function nowMs(): number {
  return Date.now();
}

export function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function createSaasDatabase(rootDir: string, customPath?: string): SaasDb {
  const dataDir = path.resolve(rootDir, 'data');
  if (!customPath) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const dbPath = customPath || path.join(dataDir, 'koji-saas.sqlite');
  const db = new DatabaseSync(dbPath);

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS platform_users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      platform_role TEXT NOT NULL CHECK (platform_role IN ('super_admin', 'platform_ops', 'platform_support', 'platform_billing')),
      active INTEGER NOT NULL DEFAULT 1,
      mfa_enabled INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS plans (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      monthly_price_idr INTEGER NOT NULL DEFAULT 0,
      annual_price_idr INTEGER NOT NULL DEFAULT 0,
      max_branches INTEGER NOT NULL DEFAULT 1,
      max_staff INTEGER NOT NULL DEFAULT 10,
      max_products INTEGER NOT NULL DEFAULT 100,
      ai_monthly_budget_idr INTEGER NOT NULL DEFAULT 0,
      features_json TEXT NOT NULL DEFAULT '[]',
      active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tenants (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      business_type TEXT NOT NULL DEFAULT 'cafe',
      status TEXT NOT NULL CHECK (status IN ('pending_verification', 'onboarding', 'active', 'suspended', 'archived')),
      is_flagship INTEGER NOT NULL DEFAULT 0,
      website_type TEXT NOT NULL CHECK (website_type IN ('flagship_3d', 'standard_builder')),
      owner_email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
      currency TEXT NOT NULL DEFAULT 'IDR',
      tax_rate_percent REAL NOT NULL DEFAULT 11,
      brand_color TEXT NOT NULL DEFAULT '#C81E1E',
      logo_url TEXT NOT NULL DEFAULT '',
      onboarding_json TEXT NOT NULL DEFAULT '{}',
      verified_at INTEGER,
      verified_by TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS branches (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      address TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      opening_hours TEXT NOT NULL DEFAULT '08:00 - 22:00',
      status TEXT NOT NULL CHECK (status IN ('active', 'inactive')) DEFAULT 'active',
      is_primary INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (tenant_id, code),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS tenant_memberships (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      user_email TEXT NOT NULL,
      user_name TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL CHECK (role IN ('owner', 'manager', 'admin', 'warehouse', 'barista', 'kasir', 'runner', 'support')),
      branch_scope TEXT NOT NULL CHECK (branch_scope IN ('all', 'restricted')) DEFAULT 'all',
      status TEXT NOT NULL CHECK (status IN ('active', 'invited', 'suspended')) DEFAULT 'active',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (tenant_id, user_email),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS branch_grants (
      membership_id TEXT NOT NULL,
      tenant_id TEXT NOT NULL,
      branch_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (membership_id, branch_id),
      FOREIGN KEY (membership_id) REFERENCES tenant_memberships(id) ON DELETE CASCADE,
      FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      plan_id TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('trialing', 'active', 'past_due', 'cancelled', 'paused')),
      billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'annual')) DEFAULT 'monthly',
      price_idr INTEGER NOT NULL DEFAULT 0,
      trial_ends_at INTEGER,
      current_period_start INTEGER NOT NULL,
      current_period_end INTEGER NOT NULL,
      provider TEXT NOT NULL DEFAULT 'manual_invoice',
      provider_sub_id TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT,
      FOREIGN KEY (plan_id) REFERENCES plans(id)
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      subscription_id TEXT,
      invoice_number TEXT NOT NULL UNIQUE,
      amount_idr INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('draft', 'open', 'paid', 'void', 'uncollectible')),
      due_date INTEGER NOT NULL,
      paid_at INTEGER,
      payment_ref TEXT,
      note TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS usage_events (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      metric TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 1,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tenant_domains (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      hostname TEXT NOT NULL UNIQUE,
      is_primary INTEGER NOT NULL DEFAULT 0,
      verification_status TEXT NOT NULL CHECK (verification_status IN ('pending', 'verified', 'failed')) DEFAULT 'pending',
      verification_token TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS support_access_grants (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      platform_user_id TEXT NOT NULL,
      platform_user_email TEXT NOT NULL,
      reason TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      revoked_at INTEGER,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_events (
      id TEXT PRIMARY KEY,
      tenant_id TEXT,
      branch_id TEXT,
      actor_type TEXT NOT NULL CHECK (actor_type IN ('platform', 'tenant', 'customer', 'system')),
      actor_email TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      ip_address TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS webhooks (
      id TEXT PRIMARY KEY,
      tenant_id TEXT,
      name TEXT NOT NULL,
      target_url TEXT NOT NULL,
      events_json TEXT NOT NULL DEFAULT '[]',
      secret_hash TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      id TEXT PRIMARY KEY,
      tenant_id TEXT,
      name TEXT NOT NULL,
      key_prefix TEXT NOT NULL,
      key_hash TEXT NOT NULL,
      scopes_json TEXT NOT NULL DEFAULT '[]',
      revoked_at INTEGER,
      created_by TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    -- Website Builder (Standard Non-3D Templates) + Draft/Publish/Rollback
    CREATE TABLE IF NOT EXISTS website_configs (
      tenant_id TEXT PRIMARY KEY,
      template_id TEXT NOT NULL,
      draft_json TEXT NOT NULL,
      published_json TEXT,
      published_version INTEGER NOT NULL DEFAULT 0,
      updated_by TEXT,
      updated_at INTEGER NOT NULL,
      published_at INTEGER,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS website_revisions (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      version INTEGER NOT NULL,
      template_id TEXT NOT NULL,
      snapshot_json TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      published_by TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      UNIQUE (tenant_id, version),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS website_blog_posts (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      slug TEXT NOT NULL,
      title TEXT NOT NULL,
      excerpt TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL DEFAULT '',
      cover_image TEXT NOT NULL DEFAULT '',
      author_name TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('draft', 'published')) DEFAULT 'draft',
      published_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (tenant_id, slug),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS website_faqs (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      published INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS website_reservations (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      branch_id TEXT,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_email TEXT NOT NULL DEFAULT '',
      party_size INTEGER NOT NULL DEFAULT 2,
      reserved_for TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'seated', 'cancelled', 'completed')) DEFAULT 'pending',
      created_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    -- Native KOJI Commerce Engine (Shopify-Inspired, Zero External Shopify Dependency)
    CREATE TABLE IF NOT EXISTS commerce_products (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      branch_id TEXT,
      sku TEXT NOT NULL DEFAULT '',
      barcode TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      slug TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Signature',
      status TEXT NOT NULL CHECK (status IN ('draft', 'active', 'archived')) DEFAULT 'draft',
      price_idr INTEGER NOT NULL DEFAULT 0,
      compare_at_idr INTEGER,
      cost_idr INTEGER,
      track_inventory INTEGER NOT NULL DEFAULT 1,
      stock_qty INTEGER NOT NULL DEFAULT 0,
      media_json TEXT NOT NULL DEFAULT '[]',
      options_json TEXT NOT NULL DEFAULT '[]',
      variants_json TEXT NOT NULL DEFAULT '[]',
      channels_json TEXT NOT NULL DEFAULT '["web","pos"]',
      tags_json TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (tenant_id, slug),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS commerce_collections (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      title TEXT NOT NULL,
      slug TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '',
      published INTEGER NOT NULL DEFAULT 1,
      product_ids_json TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (tenant_id, slug),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS commerce_customers (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      addresses_json TEXT NOT NULL DEFAULT '[]',
      tags_json TEXT NOT NULL DEFAULT '[]',
      segment TEXT NOT NULL DEFAULT 'new',
      notes TEXT NOT NULL DEFAULT '',
      orders_count INTEGER NOT NULL DEFAULT 0,
      total_spent_idr INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS commerce_discounts (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      code TEXT NOT NULL,
      title TEXT NOT NULL,
      discount_type TEXT NOT NULL CHECK (discount_type IN ('percentage', 'fixed', 'bundle')),
      value REAL NOT NULL,
      min_order_idr INTEGER NOT NULL DEFAULT 0,
      usage_limit INTEGER,
      used_count INTEGER NOT NULL DEFAULT 0,
      auto_apply INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      starts_at INTEGER,
      ends_at INTEGER,
      created_at INTEGER NOT NULL,
      UNIQUE (tenant_id, code),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS commerce_payment_configs (
      tenant_id TEXT PRIMARY KEY,
      provider TEXT NOT NULL DEFAULT 'none',
      enabled_methods_json TEXT NOT NULL DEFAULT '["cash_on_pickup","bank_transfer_manual"]',
      delivery_flat_fee_idr INTEGER NOT NULL DEFAULT 12000,
      free_delivery_min_idr INTEGER NOT NULL DEFAULT 100000,
      pickup_enabled INTEGER NOT NULL DEFAULT 1,
      delivery_enabled INTEGER NOT NULL DEFAULT 1,
      bank_instructions TEXT NOT NULL DEFAULT '',
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS commerce_orders (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      branch_id TEXT,
      order_number TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'web',
      fulfillment_type TEXT NOT NULL CHECK (fulfillment_type IN ('dine_in', 'pickup', 'delivery', 'pos')) DEFAULT 'pickup',
      customer_id TEXT,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL DEFAULT '',
      customer_email TEXT NOT NULL DEFAULT '',
      shipping_address TEXT NOT NULL DEFAULT '',
      items_json TEXT NOT NULL,
      subtotal_idr INTEGER NOT NULL,
      discount_code TEXT,
      discount_idr INTEGER NOT NULL DEFAULT 0,
      delivery_fee_idr INTEGER NOT NULL DEFAULT 0,
      tax_idr INTEGER NOT NULL DEFAULT 0,
      total_idr INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('open', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled')) DEFAULT 'open',
      payment_status TEXT NOT NULL CHECK (payment_status IN ('awaiting_payment', 'pending_provider_confirmation', 'paid', 'refunded', 'partially_refunded')) DEFAULT 'awaiting_payment',
      fulfillment_status TEXT NOT NULL CHECK (fulfillment_status IN ('unfulfilled', 'in_progress', 'fulfilled', 'returned')) DEFAULT 'unfulfilled',
      payment_method TEXT NOT NULL DEFAULT 'cash_on_pickup',
      payment_ref TEXT,
      refund_amount_idr INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (tenant_id, order_number),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS commerce_order_events (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      order_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      message TEXT NOT NULL,
      actor_email TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (order_id) REFERENCES commerce_orders(id) ON DELETE CASCADE
    );

    -- Unified Inbox & Channel Connections
    CREATE TABLE IF NOT EXISTS channel_connections (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      channel TEXT NOT NULL CHECK (channel IN ('website_chat', 'order_chat', 'whatsapp', 'instagram', 'messenger', 'email')),
      status TEXT NOT NULL CHECK (status IN ('active', 'not_configured', 'disconnected', 'error')) DEFAULT 'not_configured',
      display_name TEXT NOT NULL DEFAULT '',
      config_json TEXT NOT NULL DEFAULT '{}',
      updated_at INTEGER NOT NULL,
      UNIQUE (tenant_id, channel),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS inbox_conversations (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      branch_id TEXT,
      channel TEXT NOT NULL,
      customer_id TEXT,
      customer_name TEXT NOT NULL,
      customer_contact TEXT NOT NULL DEFAULT '',
      order_id TEXT,
      subject TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('open', 'pending', 'resolved', 'escalated')) DEFAULT 'open',
      priority TEXT NOT NULL CHECK (priority IN ('low', 'normal', 'high', 'urgent')) DEFAULT 'normal',
      assigned_to TEXT,
      sla_due_at INTEGER,
      ai_handoff INTEGER NOT NULL DEFAULT 0,
      last_message_preview TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS inbox_messages (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      conversation_id TEXT NOT NULL,
      sender_type TEXT NOT NULL CHECK (sender_type IN ('customer', 'staff', 'ai', 'system')),
      sender_name TEXT NOT NULL,
      body TEXT NOT NULL,
      is_internal_note INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (conversation_id) REFERENCES inbox_conversations(id) ON DELETE CASCADE
    );

    -- KOJI AI Governance, Approvals & Metering
    CREATE TABLE IF NOT EXISTS ai_usage_logs (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      assistant_type TEXT NOT NULL,
      provider TEXT NOT NULL,
      model TEXT NOT NULL,
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      estimated_cost_idr INTEGER NOT NULL DEFAULT 0,
      actor_email TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ai_approval_requests (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      branch_id TEXT,
      action_type TEXT NOT NULL,
      summary TEXT NOT NULL,
      payload_json TEXT NOT NULL DEFAULT '{}',
      requested_by TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')) DEFAULT 'pending',
      reviewed_by TEXT,
      reviewed_at INTEGER,
      review_note TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    -- Hospitality Extension (Optional per tenant)
    CREATE TABLE IF NOT EXISTS hospitality_rooms (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      branch_id TEXT,
      room_number TEXT NOT NULL,
      room_type TEXT NOT NULL,
      nightly_rate_idr INTEGER NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 2,
      status TEXT NOT NULL CHECK (status IN ('available', 'occupied', 'dirty', 'maintenance')) DEFAULT 'available',
      amenities_json TEXT NOT NULL DEFAULT '[]',
      updated_at INTEGER NOT NULL,
      UNIQUE (tenant_id, room_number),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS hospitality_reservations (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      branch_id TEXT,
      room_id TEXT NOT NULL,
      guest_name TEXT NOT NULL,
      guest_phone TEXT NOT NULL,
      check_in TEXT NOT NULL,
      check_out TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('reserved', 'checked_in', 'checked_out', 'cancelled')) DEFAULT 'reserved',
      total_idr INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      FOREIGN KEY (room_id) REFERENCES hospitality_rooms(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_branches_tenant ON branches(tenant_id);
    CREATE INDEX IF NOT EXISTS idx_memberships_email ON tenant_memberships(user_email);
    CREATE INDEX IF NOT EXISTS idx_memberships_tenant ON tenant_memberships(tenant_id);
    CREATE INDEX IF NOT EXISTS idx_audit_tenant_time ON audit_events(tenant_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_products_tenant_status ON commerce_products(tenant_id, status);
    CREATE INDEX IF NOT EXISTS idx_orders_tenant_time ON commerce_orders(tenant_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_customers_tenant ON commerce_customers(tenant_id);
    CREATE INDEX IF NOT EXISTS idx_inbox_tenant_time ON inbox_conversations(tenant_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_ai_usage_tenant ON ai_usage_logs(tenant_id, created_at DESC);
  `);

  const transaction = <T,>(fn: () => T): T => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  };

  seedInitialData(db);

  const dbProvider: DbProvider =
    (process.env.DB_PROVIDER || '').trim().toLowerCase() === 'postgres' ? 'postgres' : 'sqlite';

  return {
    db,
    asyncDb: createAsyncSqliteDb(db),
    dbProvider,
    dbPath,
    close: () => db.close(),
    transaction,
  };
}

function seedInitialData(db: DatabaseSync): void {
  const ts = nowMs();

  // Seed canonical migration marker
  db.prepare(`INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?) ON CONFLICT DO NOTHING`).run(
    '001_multi_tenant_schema',
    ts
  );

  // Seed subscription plans
  const plans = [
    {
      id: 'plan_starter',
      code: 'starter',
      name: 'KOJI Starter',
      description: 'Single-outlet cafe, bakery, or cloud kitchen with standard website & POS.',
      monthly_price_idr: 299000,
      annual_price_idr: 2990000,
      max_branches: 1,
      max_staff: 8,
      max_products: 100,
      ai_monthly_budget_idr: 50000,
      features: ['website_builder', 'commerce_core', 'pos', 'qr_ordering', 'basic_reports'],
    },
    {
      id: 'plan_growth',
      code: 'growth',
      name: 'KOJI Growth',
      description: 'Growing F&B brands needing multi-branch ERP, inventory, CRM & unified inbox.',
      monthly_price_idr: 799000,
      annual_price_idr: 7990000,
      max_branches: 5,
      max_staff: 40,
      max_products: 500,
      ai_monthly_budget_idr: 200000,
      features: ['website_builder', 'commerce_core', 'pos', 'kds', 'inventory_erp', 'procurement', 'crm_loyalty', 'unified_inbox', 'custom_domain'],
    },
    {
      id: 'plan_scale',
      code: 'scale',
      name: 'KOJI Scale',
      description: 'Multi-outlet hospitality groups with full HR, finance, hospitality & AI automation.',
      monthly_price_idr: 1799000,
      annual_price_idr: 17990000,
      max_branches: 25,
      max_staff: 200,
      max_products: 2500,
      ai_monthly_budget_idr: 750000,
      features: ['website_builder', 'commerce_core', 'pos', 'kds', 'inventory_erp', 'procurement', 'finance_full', 'hr_payroll', 'crm_loyalty', 'unified_inbox', 'ai_copilot', 'hospitality', 'custom_domain', 'api_access'],
    },
    {
      id: 'plan_flagship',
      code: 'flagship_enterprise',
      name: 'KOJI Flagship Enterprise',
      description: 'Custom showcase experience (including 3D flagship web), unlimited scale & SLA.',
      monthly_price_idr: 4500000,
      annual_price_idr: 45000000,
      max_branches: 100,
      max_staff: 1000,
      max_products: 10000,
      ai_monthly_budget_idr: 2500000,
      features: ['flagship_3d_website', 'website_builder', 'commerce_core', 'pos', 'kds', 'inventory_erp', 'procurement', 'finance_full', 'hr_payroll', 'crm_loyalty', 'unified_inbox', 'ai_copilot', 'hospitality', 'custom_domain', 'api_access', 'white_label'],
    },
  ];

  const insertPlan = db.prepare(`
    INSERT INTO plans (
      id, code, name, description, monthly_price_idr, annual_price_idr,
      max_branches, max_staff, max_products, ai_monthly_budget_idr, features_json, active, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    ON CONFLICT DO NOTHING
  `);
  for (const p of plans) {
    insertPlan.run(
      p.id,
      p.code,
      p.name,
      p.description,
      p.monthly_price_idr,
      p.annual_price_idr,
      p.max_branches,
      p.max_staff,
      p.max_products,
      p.ai_monthly_budget_idr,
      JSON.stringify(p.features),
      ts
    );
  }

  // Seed RAW DIGITAL TECH bootstrap platform operator (Platform Owner is strictly separated from KOJI SPACE tenant)
  const platformEmails = new Set<string>(
    (process.env.PLATFORM_ADMIN_EMAILS || 'rawintegrate@gmail.com')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
  // Clean up legacy bootstrap emails from existing databases without touching tenant business records
  db.prepare(
    `DELETE FROM platform_users WHERE lower(email) IN ('adhibbagusnf009@gmail.com', 'cultureterate@gmail.com', 'kojispace@gmail.com')`
  ).run();
  db.prepare(
    `DELETE FROM tenant_memberships WHERE tenant_id = ? AND lower(user_email) IN ('adhibbagusnf009@gmail.com', 'cultureterate@gmail.com')`
  ).run(KOJI_FLAGSHIP_TENANT_ID);

  const insertPlatformUser = db.prepare(`
    INSERT INTO platform_users (id, email, name, platform_role, active, mfa_enabled, created_at, updated_at)
    VALUES (?, ?, ?, 'super_admin', 1, 0, ?, ?)
    ON CONFLICT DO NOTHING
  `);
  for (const email of platformEmails) {
    const id = `plat_${crypto.createHash('sha256').update(email).digest('hex').slice(0, 12)}`;
    insertPlatformUser.run(id, email, email === 'rawintegrate@gmail.com' ? 'RAW DIGITAL TECH Super Admin' : email.split('@')[0], ts, ts);
  }

  // Register KOJI SPACE as the first flagship persistent tenant.
  // HONEST STATUS: Starts as 'pending_verification' — NEVER forced 'active' from frontend mocks.
  // Super Admin must verify DB invariants via POST /api/super-admin/tenants/:id/verify-and-activate.
  const flagshipOnboarding = {
    businessProfile: true,
    primaryBranch: true,
    ownerMembership: true,
    flagshipWebsiteConnected: true,
    commerceInitialized: true,
    paymentProviderVerified: false,
    channelsConnected: false,
    dbInvariantsVerified: false,
  };

  db.prepare(`
    INSERT INTO tenants (
      id, slug, name, business_type, status, is_flagship, website_type,
      owner_email, phone, address, timezone, currency, tax_rate_percent,
      brand_color, logo_url, onboarding_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'pending_verification', 1, 'flagship_3d', ?, ?, ?, 'Asia/Jakarta', 'IDR', 11, '#183629', '', ?, ?, ?)
    ON CONFLICT DO NOTHING
  `).run(
    KOJI_FLAGSHIP_TENANT_ID,
    KOJI_FLAGSHIP_SLUG,
    'KOJI SPACE',
    'cafe',
    'kojispace@gmail.com',
    '+62-812-0000-0000',
    'Perumahan Griya Shanta Blok K No. 360, Malang',
    JSON.stringify(flagshipOnboarding),
    ts,
    ts
  );

  // First primary branch for KOJI SPACE
  db.prepare(`
    INSERT INTO branches (
      id, tenant_id, code, name, address, phone, opening_hours, status, is_primary, created_at, updated_at
    ) VALUES (?, ?, 'GS-MLG', 'KOJI SPACE — Griya Shanta', 'Perumahan Griya Shanta Blok K No. 360, Malang', '', '08:00 - 23:00', 'active', 1, ?, ?)
    ON CONFLICT DO NOTHING
  `).run(KOJI_FLAGSHIP_BRANCH_ID, KOJI_FLAGSHIP_TENANT_ID, ts, ts);

  // Seed KOJI SPACE flagship tenant owner membership (strictly separated from platform_users)
  const flagshipOwnerEmail = 'kojispace@gmail.com';
  db.prepare(`
    INSERT INTO tenant_memberships (
      id, tenant_id, user_email, user_name, role, branch_scope, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'owner', 'all', 'active', ?, ?)
    ON CONFLICT DO NOTHING
  `).run(
    `mem_koji_${crypto.createHash('sha256').update(flagshipOwnerEmail).digest('hex').slice(0, 10)}`,
    KOJI_FLAGSHIP_TENANT_ID,
    flagshipOwnerEmail,
    'Owner KOJI SPACE',
    ts,
    ts
  );

  // Flagship subscription (trialing until billing provider verifies payment — never faked as paid!)
  db.prepare(`
    INSERT INTO subscriptions (
      id, tenant_id, plan_id, status, billing_cycle, price_idr,
      trial_ends_at, current_period_start, current_period_end, provider, created_at, updated_at
    ) VALUES (?, ?, 'plan_flagship', 'trialing', 'monthly', 0, ?, ?, ?, 'internal_flagship', ?, ?)
    ON CONFLICT DO NOTHING
  `).run(
    'sub_koji_space_flagship',
    KOJI_FLAGSHIP_TENANT_ID,
    ts + 30 * 86400_000,
    ts,
    ts + 30 * 86400_000,
    ts,
    ts
  );

  // Honest channel connections for KOJI SPACE
  const channels: Array<{ channel: string; status: string; display: string }> = [
    { channel: 'website_chat', status: 'active', display: 'KOJI Website Chat' },
    { channel: 'order_chat', status: 'active', display: 'Existing Order Chat' },
    { channel: 'whatsapp', status: 'not_configured', display: 'WhatsApp Business' },
    { channel: 'instagram', status: 'not_configured', display: 'Instagram DM' },
    { channel: 'messenger', status: 'not_configured', display: 'Facebook Messenger' },
    { channel: 'email', status: 'not_configured', display: 'Support Email (SMTP)' },
  ];
  const insertChannel = db.prepare(`
    INSERT INTO channel_connections (id, tenant_id, channel, status, display_name, config_json, updated_at)
    VALUES (?, ?, ?, ?, ?, '{}', ?)
    ON CONFLICT DO NOTHING
  `);
  for (const c of channels) {
    insertChannel.run(`ch_koji_${c.channel}`, KOJI_FLAGSHIP_TENANT_ID, c.channel, c.status, c.display, ts);
  }

  // Default payment config (no fake gateway — manual/cash pending until provider keys configured)
  db.prepare(`
    INSERT INTO commerce_payment_configs (
      tenant_id, provider, enabled_methods_json, delivery_flat_fee_idr, free_delivery_min_idr,
      pickup_enabled, delivery_enabled, bank_instructions, updated_at
    ) VALUES (?, 'none', '["cash_on_pickup","bank_transfer_manual"]', 12000, 100000, 1, 1, 'Configure live payment gateway credentials before enabling automated capture.', ?)
    ON CONFLICT DO NOTHING
  `).run(KOJI_FLAGSHIP_TENANT_ID, ts);
}

export function seedDefaultTenantChannelsAndPayments(db: DatabaseSync, tenantId: string): void {
  const ts = nowMs();
  const channels: Array<{ channel: string; status: string; display: string }> = [
    { channel: 'website_chat', status: 'active', display: 'Website Chat' },
    { channel: 'order_chat', status: 'active', display: 'Order Chat' },
    { channel: 'whatsapp', status: 'not_configured', display: 'WhatsApp Business' },
    { channel: 'instagram', status: 'not_configured', display: 'Instagram DM' },
    { channel: 'messenger', status: 'not_configured', display: 'Facebook Messenger' },
    { channel: 'email', status: 'not_configured', display: 'Support Email (SMTP)' },
  ];
  const insertChannel = db.prepare(`
    INSERT INTO channel_connections (id, tenant_id, channel, status, display_name, config_json, updated_at)
    VALUES (?, ?, ?, ?, ?, '{}', ?)
    ON CONFLICT DO NOTHING
  `);
  for (const c of channels) {
    insertChannel.run(uid('ch'), tenantId, c.channel, c.status, c.display, ts);
  }
  db.prepare(`
    INSERT INTO commerce_payment_configs (
      tenant_id, provider, enabled_methods_json, delivery_flat_fee_idr, free_delivery_min_idr,
      pickup_enabled, delivery_enabled, bank_instructions, updated_at
    ) VALUES (?, 'none', '["cash_on_pickup","bank_transfer_manual"]', 12000, 100000, 1, 1, '', ?)
    ON CONFLICT DO NOTHING
  `).run(tenantId, ts);
}
