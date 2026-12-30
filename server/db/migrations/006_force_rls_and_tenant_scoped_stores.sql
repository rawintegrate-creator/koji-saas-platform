-- ============================================================================
-- KOJI PLATFORM — P0 COMPLETE MULTI-TENANT ISOLATION & FORCE RLS (006)
-- Upgrades all tenant-owned tables across migrations 001..005 to FORCE ROW
-- LEVEL SECURITY (so even table owners cannot bypass tenant policies) and
-- partitions `app_store_documents` strictly by `tenant_id`.
-- ============================================================================

-- 1. Add domain verification & publication metadata to tenant_storefront_configs
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'tenant_storefront_configs') THEN
    ALTER TABLE tenant_storefront_configs ADD COLUMN IF NOT EXISTS tenant_slug TEXT;
    ALTER TABLE tenant_storefront_configs ADD COLUMN IF NOT EXISTS domain_verified BOOLEAN NOT NULL DEFAULT false;
    ALTER TABLE tenant_storefront_configs ADD COLUMN IF NOT EXISTS storefront_published BOOLEAN NOT NULL DEFAULT false;
    CREATE UNIQUE INDEX IF NOT EXISTS uq_storefront_verified_domain
      ON tenant_storefront_configs (lower(domain))
      WHERE domain_verified = true AND domain <> '';
  END IF;
END $$;

-- 2. Upgrade `app_store_documents` to be strictly tenant-scoped (tenant_id + store_key)
--    Preserves any existing rows by associating legacy global rows to canonical `koji-space` tenant
--    ONLY when that tenant exists.
DO $$
DECLARE
  has_tenant_col BOOLEAN;
  koji_uuid UUID;
BEGIN
  SELECT id INTO koji_uuid FROM tenants WHERE slug = 'koji-space' LIMIT 1;

  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'app_store_documents') THEN
    CREATE TABLE app_store_documents (
      tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      store_key TEXT NOT NULL,
      payload JSONB NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (tenant_id, store_key)
    );
  ELSE
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'app_store_documents' AND column_name = 'tenant_id'
    ) INTO has_tenant_col;

    IF NOT has_tenant_col THEN
      ALTER TABLE app_store_documents ADD COLUMN tenant_id UUID;
      IF koji_uuid IS NOT NULL THEN
        UPDATE app_store_documents SET tenant_id = koji_uuid WHERE tenant_id IS NULL;
      END IF;
      -- Remove orphaned rows only if no tenant exists; otherwise NOT NULL enforces strict ownership
      DELETE FROM app_store_documents WHERE tenant_id IS NULL;
      ALTER TABLE app_store_documents ALTER COLUMN tenant_id SET NOT NULL;
      ALTER TABLE app_store_documents DROP CONSTRAINT IF EXISTS app_store_documents_pkey;
      ALTER TABLE app_store_documents ADD PRIMARY KEY (tenant_id, store_key);
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE table_schema = current_schema() AND table_name = 'app_store_documents' AND constraint_name = 'fk_app_store_documents_tenant'
      ) THEN
        ALTER TABLE app_store_documents
          ADD CONSTRAINT fk_app_store_documents_tenant
          FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE;
      END IF;
    END IF;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_app_store_documents_tenant ON app_store_documents (tenant_id);

-- 3. Platform-global document table (ONLY for non-tenant platform control plane records:
--    tenants directory, platform leads, staff identity registry)
CREATE TABLE IF NOT EXISTS platform_global_documents (
  store_key TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Apply ENABLE + FORCE ROW LEVEL SECURITY + strict NULLIF typed policy to ALL tenant-owned tables
DO $$
DECLARE
  rec RECORD;
  pol TEXT;
  rhs TEXT;
BEGIN
  FOR rec IN
    SELECT t.table_name, c.data_type
    FROM information_schema.tables t
    INNER JOIN information_schema.columns c
      ON c.table_schema = t.table_schema AND c.table_name = t.table_name AND c.column_name = 'tenant_id'
    WHERE t.table_schema = current_schema()
      AND t.table_type = 'BASE TABLE'
      AND t.table_name NOT IN ('tenants', 'audit_events')
  LOOP
    pol := 'tenant_isolation_force_' || rec.table_name;
    rhs := CASE
      WHEN rec.data_type = 'uuid' THEN 'NULLIF(current_setting(''app.current_tenant_id'', true), '''')::uuid'
      ELSE 'NULLIF(current_setting(''app.current_tenant_id'', true), '''')'
    END;
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', rec.table_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', rec.table_name);
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = current_schema() AND tablename = rec.table_name AND policyname = pol
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON %I USING (tenant_id = %s) WITH CHECK (tenant_id = %s)',
        pol,
        rec.table_name,
        rhs,
        rhs
      );
    END IF;
  END LOOP;
END $$;
