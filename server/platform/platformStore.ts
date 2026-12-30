import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getPgPool, runPlatformMigrations } from '../db/postgresPool';
import { readAuthoritativeStore, writeAuthoritativeStore } from '../db/pgDocumentStore';
import { FEATURE_BY_KEY, KOJI_FEATURE_CATALOG } from './featureCatalog';
import { hasEntitlement, type TenantEntitlement } from './tenantContext';
import { recordAuditEvent, listAuditEvents, type AuditEventRecord } from './auditLog';

export interface PlatformTenant {
  id: string;
  slug: string;
  name: string;
  plan: 'starter' | 'professional' | 'enterprise';
  status: 'trial' | 'active' | 'suspended' | 'cancelled';
  defaultLocale: 'EN' | 'ID';
  outlets: number;
  createdAt: string;
}

export interface RndProjectRecord {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  stage: 'concept' | 'formula' | 'trial' | 'evaluation' | 'approval' | 'released';
  version: string;
  targetPriceIdr: number;
  estimatedHppIdr: number;
  allergens: string[];
  releasedSnapshot: {
    releasedAt: string;
    version: string;
    hppIdr: number;
    snapshotHash: string;
  } | null;
  createdAt: string;
}

export interface NavBuilderItem {
  id: string;
  label: string;
  routeKey: string;
  featureKey: string;
  visible: boolean;
  order: number;
}

export interface FormFieldSchema {
  id: string;
  label: string;
  fieldType: 'text' | 'number' | 'currency' | 'photo' | 'select' | 'textarea';
  required: boolean;
}

export type LeadStatus =
  | 'new'
  | 'contacted'
  | 'qualified'
  | 'proposal_sent'
  | 'converted'
  | 'archived';

export interface LeadActivityRecord {
  id: string;
  actorEmail: string;
  action: string;
  note: string;
  createdAt: string;
}

export interface MarketingLeadRecord {
  id: string;
  fullName: string;
  workEmail: string;
  businessName: string;
  industry: string;
  outlets: number;
  brands: number;
  requiredModules: string[];
  operationalChallenges: string;
  consultationMethod: 'video_call' | 'email_proposal' | 'guided_sandbox' | 'on_site_briefing';
  recommendedTrack: 'STARTER' | 'GROWTH' | 'SCALE' | 'ENTERPRISE';
  privacyConsent: boolean;
  source: string;
  status: LeadStatus;
  assignedTo: string | null;
  duplicateOf: string | null;
  activities: LeadActivityRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface PlatformState {
  tenants: PlatformTenant[];
  entitlements: TenantEntitlement[];
  rndProjects: RndProjectRecord[];
  navigationConfigs: Record<string, NavBuilderItem[]>;
  formSchemas: Record<string, FormFieldSchema[]>;
  leads: MarketingLeadRecord[];
  audit: AuditEventRecord[];
}

const DEFAULT_NAV_CONFIG: NavBuilderItem[] = [
  { id: 'nav-overview', label: 'Dashboard', routeKey: 'overview', featureKey: 'portal.owner', visible: true, order: 1 },
  { id: 'nav-pos', label: 'POS & Cashier', routeKey: 'pos', featureKey: 'pos.cashier', visible: true, order: 2 },
  { id: 'nav-orders', label: 'Kitchen & Bar (KDS)', routeKey: 'orders', featureKey: 'kitchen.production', visible: true, order: 3 },
  { id: 'nav-products', label: 'Menu & Pricing', routeKey: 'products', featureKey: 'menu.management', visible: true, order: 4 },
  { id: 'nav-inventory', label: 'Inventory & Warehouse', routeKey: 'warehouse', featureKey: 'inventory.management', visible: true, order: 5 },
  { id: 'nav-rnd', label: 'KOJI R&D Studio', routeKey: 'rnd', featureKey: 'rnd.product_development', visible: true, order: 6 },
  { id: 'nav-finance', label: 'Cashbook & Finance', routeKey: 'cashbook', featureKey: 'finance.accounting', visible: true, order: 7 },
];

const DEFAULT_FORM_SCHEMA: FormFieldSchema[] = [
  { id: 'fld-cash', label: 'Opening Cash Balance', fieldType: 'currency', required: true },
  { id: 'fld-bar-photo', label: 'Bar & Espresso Cleanliness Photo', fieldType: 'photo', required: true },
  { id: 'fld-handover', label: 'Shift Handover Notes', fieldType: 'textarea', required: false },
];

const ENTERPRISE_TENANT_FEATURE_KEYS = KOJI_FEATURE_CATALOG.filter(
  (f) => f.key !== 'platform.superadmin'
).map((f) => f.key);

const isCleanProduction = () =>
  process.env.NODE_ENV === 'production' && process.env.KOJI_ALLOW_DEMO_SEEDS !== 'true';

const DEFAULT_STATE = (): PlatformState => {
  const now = Date.now();

  return {
    tenants: [
      {
        id: 'tenant-koji-space',
        slug: isCleanProduction() ? 'workspace' : 'koji-space',
        name: isCleanProduction() ? 'KOJI Primary Workspace' : 'KOJI SPACE',
        plan: 'enterprise',
        status: 'active',
        defaultLocale: 'EN',
        outlets: isCleanProduction() ? 1 : 3,
        createdAt: new Date().toISOString(),
      },
    ],
    entitlements: ENTERPRISE_TENANT_FEATURE_KEYS.map((key) => ({
      tenantId: 'tenant-koji-space',
      featureKey: key,
      source: 'plan',
      isEnabled: true,
      effectiveFrom: now - 1000,
      effectiveUntil: null,
    })),
    rndProjects: isCleanProduction()
      ? []
      : [
          {
            id: 'rnd-001',
            tenantId: 'tenant-koji-space',
            code: 'RND-101',
            name: 'Matcha Cream Latte v3',
            stage: 'approval',
            version: '3.2',
            targetPriceIdr: 35000,
            estimatedHppIdr: 9450,
            allergens: ['Dairy'],
            releasedSnapshot: null,
            createdAt: new Date().toISOString(),
          },
        ],
    navigationConfigs: {
      'tenant-koji-space': DEFAULT_NAV_CONFIG,
    },
    formSchemas: {
      'tenant-koji-space': DEFAULT_FORM_SCHEMA,
    },
    leads: [],
    audit: [],
  };
};

export class PlatformStore {
  private readonly rootDir: string;
  private readonly filePath: string;
  private state: PlatformState | null = null;
  private storageModeState: 'postgres-connected' | 'postgres-error-fallback' | 'local-json-fallback' =
    'local-json-fallback';
  private migrationChecked = false;
  private writeLock: Promise<void> = Promise.resolve();
  private rndApprovalChecker: ((tenantId: string, projectId: string) => Promise<boolean>) | null = null;

  constructor(rootDir: string) {
    this.rootDir = rootDir;
    this.filePath = path.resolve(rootDir, 'data', 'platform-state.json');
  }

  setRndApprovalChecker(fn: (tenantId: string, projectId: string) => Promise<boolean>): void {
    this.rndApprovalChecker = fn;
  }

  get storageMode() {
    return this.storageModeState;
  }

  private async ensureMigrationChecked(): Promise<void> {
    if (this.migrationChecked) return;
    this.migrationChecked = true;
    const res = await runPlatformMigrations(this.rootDir);
    if (res.mode === 'postgres' && res.applied) {
      this.storageModeState = 'postgres-connected';
    } else if (process.env.DATABASE_URL?.trim()) {
      this.storageModeState = 'postgres-error-fallback';
      if (process.env.REQUIRE_POSTGRES === 'true') {
        throw new Error(`REQUIRE_POSTGRES=true failed: ${res.error || 'Unable to connect to PostgreSQL'}`);
      }
    } else {
      this.storageModeState = 'local-json-fallback';
      if (process.env.REQUIRE_POSTGRES === 'true') {
        throw new Error('REQUIRE_POSTGRES=true but DATABASE_URL is not configured.');
      }
    }
  }

  private async load(): Promise<PlatformState> {
    await this.ensureMigrationChecked();
    if (this.state) return this.state;
    try {
      const parsed = await readAuthoritativeStore<Partial<PlatformState> | null>(this.filePath, null);
      if (!parsed) throw new Error('empty');
      this.state = {
        ...DEFAULT_STATE(),
        ...parsed,
        navigationConfigs: parsed.navigationConfigs || { 'tenant-koji-space': DEFAULT_NAV_CONFIG },
        formSchemas: parsed.formSchemas || { 'tenant-koji-space': DEFAULT_FORM_SCHEMA },
        leads: Array.isArray(parsed.leads) ? parsed.leads : [],
      };
    } catch {
      this.state = DEFAULT_STATE();
      await this.save(this.state);
    }
    for (const t of this.state.tenants) {
      await this.syncTenantToPg(t);
    }
    // Ensure flagship Enterprise tenant (`tenant-koji-space`) always has all 34 tenant modules provisioned
    const existingKojiKeys = new Set(
      this.state.entitlements
        .filter((e) => e.tenantId === 'tenant-koji-space')
        .map((e) => e.featureKey)
    );
    let addedEnterpriseEnt = false;
    const nowMs = Date.now();
    for (const key of ENTERPRISE_TENANT_FEATURE_KEYS) {
      if (!existingKojiKeys.has(key)) {
        this.state.entitlements.push({
          tenantId: 'tenant-koji-space',
          featureKey: key,
          source: 'plan',
          isEnabled: true,
          effectiveFrom: nowMs - 1000,
          effectiveUntil: null,
        });
        addedEnterpriseEnt = true;
      }
    }
    if (addedEnterpriseEnt) {
      await this.save(this.state);
    }
    return this.state;
  }

  private async syncTenantToPg(tenant: PlatformTenant): Promise<void> {
    const pool = getPgPool();
    if (!pool) return;
    try {
      await pool.query(
        `INSERT INTO tenants (slug, name, status, default_locale)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (slug) DO UPDATE
           SET name = EXCLUDED.name,
               status = EXCLUDED.status,
               default_locale = EXCLUDED.default_locale`,
        [
          tenant.slug.toLowerCase().trim(),
          tenant.name.trim(),
          tenant.status,
          tenant.defaultLocale || 'EN',
        ]
      );
    } catch {
      // Non-fatal in unit tests without migrations
    }
  }

  private async save(next: PlatformState): Promise<void> {
    this.state = next;
    const prev = this.writeLock;
    let release!: () => void;
    this.writeLock = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      await writeAuthoritativeStore(this.filePath, next);
    } finally {
      release();
    }
  }

  async getHealth() {
    const s = await this.load();
    return {
      ok: true,
      storageMode: this.storageModeState,
      catalogCount: KOJI_FEATURE_CATALOG.length,
      tenantCount: s.tenants.length,
      entitlementCount: s.entitlements.length,
      rndProjectCount: s.rndProjects.length,
      leadCount: s.leads.length,
    };
  }

  async listTenants(): Promise<PlatformTenant[]> {
    return (await this.load()).tenants;
  }

  async createTenant(input: {
    slug: string;
    name: string;
    plan: PlatformTenant['plan'];
    actorUserId: string;
    actorRole: string;
  }): Promise<PlatformTenant> {
    const s = await this.load();
    const tenant: PlatformTenant = {
      id: `tenant-${input.slug.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}`,
      slug: input.slug.toLowerCase().trim(),
      name: input.name.trim(),
      plan: input.plan,
      status: 'active',
      defaultLocale: 'EN',
      outlets: 1,
      createdAt: new Date().toISOString(),
    };
    s.tenants.push(tenant);
    s.audit.push(
      recordAuditEvent({
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        tenantId: tenant.id,
        action: 'tenant.created',
        targetType: 'tenant',
        targetId: tenant.id,
        reason: `Provisioned tenant ${tenant.name}`,
      })
    );
    await this.save(s);
    await this.syncTenantToPg(tenant);
    return tenant;
  }

  async listEntitlements(tenantId: string): Promise<TenantEntitlement[]> {
    return (await this.load()).entitlements.filter((e) => e.tenantId === tenantId);
  }

  async setEntitlement(input: {
    tenantId: string;
    featureKey: string;
    source: TenantEntitlement['source'];
    isEnabled: boolean;
    effectiveUntil?: number | null;
    reason: string;
    actorUserId: string;
    actorRole: string;
  }): Promise<TenantEntitlement> {
    const s = await this.load();
    const idx = s.entitlements.findIndex(
      (e) =>
        e.tenantId === input.tenantId &&
        e.featureKey === input.featureKey &&
        e.source === input.source
    );
    const rec: TenantEntitlement = {
      tenantId: input.tenantId,
      featureKey: input.featureKey,
      source: input.source,
      isEnabled: input.isEnabled,
      effectiveFrom: Date.now(),
      effectiveUntil: input.effectiveUntil ?? null,
    };
    if (idx >= 0) s.entitlements[idx] = rec;
    else s.entitlements.push(rec);

    s.audit.push(
      recordAuditEvent({
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        tenantId: input.tenantId,
        action: input.isEnabled ? 'entitlement.granted' : 'entitlement.revoked',
        targetType: 'entitlement',
        targetId: `${input.tenantId}:${input.featureKey}`,
        reason: input.reason,
      })
    );
    await this.save(s);
    return rec;
  }

  async listAudit(tenantId?: string): Promise<AuditEventRecord[]> {
    const s = await this.load();
    const merged = s.audit.length > 0 ? s.audit : listAuditEvents({ tenantId });
    const filtered = tenantId ? merged.filter((e) => e.tenantId === tenantId) : merged;
    return filtered.slice(-100).reverse();
  }

  async listRndProjects(tenantId: string): Promise<RndProjectRecord[]> {
    const s = await this.load();
    if (!hasEntitlement(s.entitlements, tenantId, 'rnd.product_development')) {
      throw Object.assign(new Error('Tenant lacks active entitlement: rnd.product_development'), { statusCode: 403 });
    }
    return s.rndProjects.filter((p) => p.tenantId === tenantId);
  }

  async createRndProject(input: {
    tenantId: string;
    code: string;
    name: string;
    targetPriceIdr: number;
    estimatedHppIdr: number;
    allergens?: string[];
    actorUserId: string;
    actorRole: string;
  }): Promise<RndProjectRecord> {
    const s = await this.load();
    if (!hasEntitlement(s.entitlements, input.tenantId, 'rnd.product_development')) {
      throw Object.assign(new Error('Tenant lacks active entitlement: rnd.product_development'), { statusCode: 403 });
    }
    const proj: RndProjectRecord = {
      id: `rnd_${Date.now()}`,
      tenantId: input.tenantId,
      code: input.code.trim(),
      name: input.name.trim(),
      stage: 'concept',
      version: '1.0',
      targetPriceIdr: Math.max(0, Number(input.targetPriceIdr) || 0),
      estimatedHppIdr: Math.max(0, Number(input.estimatedHppIdr) || 0),
      allergens: input.allergens || [],
      releasedSnapshot: null,
      createdAt: new Date().toISOString(),
    };
    s.rndProjects.push(proj);
    s.audit.push(
      recordAuditEvent({
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        tenantId: input.tenantId,
        action: 'rnd.project_created',
        targetType: 'rnd_project',
        targetId: proj.id,
        reason: `Created R&D project ${proj.name}`,
      })
    );
    await this.save(s);
    return proj;
  }

  async releaseRndProject(input: {
    tenantId: string;
    projectId: string;
    actorUserId: string;
    actorRole: string;
  }): Promise<RndProjectRecord> {
    const s = await this.load();
    if (!hasEntitlement(s.entitlements, input.tenantId, 'rnd.product_development')) {
      throw Object.assign(new Error('Tenant lacks active entitlement: rnd.product_development'), { statusCode: 403 });
    }
    const proj = s.rndProjects.find((p) => p.id === input.projectId && p.tenantId === input.tenantId);
    if (!proj) {
      throw Object.assign(new Error('R&D project not found for this tenant'), { statusCode: 404 });
    }
    const hasApprovalRecord = this.rndApprovalChecker
      ? await this.rndApprovalChecker(input.tenantId, input.projectId)
      : false;
    if (!hasApprovalRecord && proj.stage !== 'approval') {
      throw Object.assign(
        new Error(
          `Controlled release blocked: project "${proj.code}" is in stage "${proj.stage}" and requires an approved formula sign-off before production release.`
        ),
        { statusCode: 409, code: 'APPROVAL_REQUIRED' }
      );
    }
    const releasedAt = new Date().toISOString();
    const snapshotHash = crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          tenantId: proj.tenantId,
          projectId: proj.id,
          code: proj.code,
          version: proj.version,
          hppIdr: proj.estimatedHppIdr,
          targetPriceIdr: proj.targetPriceIdr,
          allergens: proj.allergens,
        })
      )
      .digest('hex');
    proj.stage = 'released';
    proj.releasedSnapshot = {
      releasedAt,
      version: proj.version,
      hppIdr: proj.estimatedHppIdr,
      snapshotHash,
    };
    s.audit.push(
      recordAuditEvent({
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        tenantId: input.tenantId,
        action: 'rnd.production_released',
        targetType: 'rnd_project',
        targetId: proj.id,
        reason: `Released immutable recipe snapshot v${proj.version} (no stock deduction performed)`,
      })
    );
    await this.save(s);

    // Controlled R&D Production Release -> Operational BackOffice Recipes sync (idempotent, zero stock deduction)
    try {
      const boFile = path.resolve(this.rootDir, 'data', 'backoffice-state.json');
      let boState: Record<string, unknown> = { recipes: [] };
      try {
        boState = JSON.parse(await fs.readFile(boFile, 'utf8')) as Record<string, unknown>;
      } catch {
        boState = { recipes: [] };
      }
      const recipes = Array.isArray(boState.recipes)
        ? [...(boState.recipes as Array<Record<string, unknown>>)]
        : [];
      const recipeKey = `rnd-rel-${proj.id}-v${proj.version}`;
      const publishedRecipe = {
        id: recipeKey,
        productId: proj.code,
        productName: proj.name,
        source: 'koji-rnd',
        tenantId: proj.tenantId,
        rndProjectId: proj.id,
        version: proj.version,
        hppIdr: proj.estimatedHppIdr,
        targetPriceIdr: proj.targetPriceIdr,
        allergens: proj.allergens,
        releasedBy: input.actorUserId,
        releasedAt,
        ingredients: [],
      };
      const existingIdx = recipes.findIndex((r) => String(r.id) === recipeKey);
      if (existingIdx >= 0) recipes[existingIdx] = publishedRecipe;
      else recipes.unshift(publishedRecipe);
      boState.recipes = recipes;
      boState.updatedAt = Date.now();
      await fs.mkdir(path.dirname(boFile), { recursive: true });
      const tmpBo = `${boFile}.${crypto.randomBytes(6).toString('hex')}.tmp`;
      await fs.writeFile(tmpBo, JSON.stringify(boState, null, 2), 'utf8');
      await fs.rename(tmpBo, boFile);
    } catch {
      // Non-fatal; R&D snapshot remains recorded in PlatformStore
    }

    return proj;
  }

  async getNavigationConfig(tenantId: string): Promise<NavBuilderItem[]> {
    const s = await this.load();
    return s.navigationConfigs[tenantId] || DEFAULT_NAV_CONFIG;
  }

  async saveNavigationConfig(input: {
    tenantId: string;
    items: NavBuilderItem[];
    actorUserId: string;
    actorRole: string;
  }): Promise<NavBuilderItem[]> {
    const s = await this.load();
    for (const item of input.items) {
      if (!FEATURE_BY_KEY.has(item.featureKey)) {
        throw Object.assign(new Error(`Invalid featureKey in navigation config: ${item.featureKey}`), {
          statusCode: 400,
        });
      }
    }
    const normalized = input.items.map((item, idx) => ({
      ...item,
      order: idx + 1,
    }));
    s.navigationConfigs[input.tenantId] = normalized;
    s.audit.push(
      recordAuditEvent({
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        tenantId: input.tenantId,
        action: 'builder.navigation_saved',
        targetType: 'navigation_config',
        targetId: input.tenantId,
        reason: `Updated ${normalized.length} navigation items`,
      })
    );
    await this.save(s);
    return normalized;
  }

  async getFormSchema(tenantId: string): Promise<FormFieldSchema[]> {
    const s = await this.load();
    return s.formSchemas[tenantId] || DEFAULT_FORM_SCHEMA;
  }

  async saveFormSchema(input: {
    tenantId: string;
    fields: FormFieldSchema[];
    actorUserId: string;
    actorRole: string;
  }): Promise<FormFieldSchema[]> {
    const s = await this.load();
    s.formSchemas[input.tenantId] = input.fields;
    s.audit.push(
      recordAuditEvent({
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        tenantId: input.tenantId,
        action: 'builder.form_schema_saved',
        targetType: 'form_schema',
        targetId: input.tenantId,
        reason: `Updated ${input.fields.length} daily report form fields`,
      })
    );
    await this.save(s);
    return input.fields;
  }

  async createLead(
    input: Omit<
      MarketingLeadRecord,
      'id' | 'createdAt' | 'updatedAt' | 'status' | 'assignedTo' | 'duplicateOf' | 'activities'
    >
  ): Promise<MarketingLeadRecord> {
    const s = await this.load();
    const nowIso = new Date().toISOString();
    const existingDup = s.leads.find(
      (l) => l.workEmail.toLowerCase() === input.workEmail.toLowerCase() && l.status !== 'archived'
    );
    const randomSuffix = Math.random().toString(36).slice(2, 8).toUpperCase();
    const lead: MarketingLeadRecord = {
      ...input,
      id: `KOJI-LEAD-${randomSuffix}`,
      status: 'new',
      assignedTo: null,
      duplicateOf: existingDup ? existingDup.id : null,
      activities: [
        {
          id: `act_${Date.now()}`,
          actorEmail: input.workEmail,
          action: 'lead.created',
          note: existingDup
            ? `Submitted via ${input.source} (possible duplicate of ${existingDup.id})`
            : `Submitted via ${input.source}`,
          createdAt: nowIso,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    s.leads.unshift(lead);
    s.audit.push(
      recordAuditEvent({
        actorUserId: input.workEmail,
        actorRole: 'public_prospect',
        tenantId: null,
        action: 'marketing.lead_submitted',
        targetType: 'marketing_lead',
        targetId: lead.id,
        reason: `Demo/Proposal inquiry from ${input.businessName} (${input.outlets} outlets, ${input.recommendedTrack})`,
      })
    );
    await this.save(s);

    // Dual-write to PostgreSQL marketing_leads when DATABASE_URL is connected
    const pgPool = this.storageModeState === 'postgres-connected' ? getPgPool() : null;
    if (pgPool) {
      await pgPool
        .query(
          `INSERT INTO marketing_leads
           (id, full_name, work_email, business_name, industry, outlets, brands, required_modules,
            operational_challenges, consultation_method, recommended_track, privacy_consent, source, status, duplicate_of)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14,$15)
           ON CONFLICT (id) DO NOTHING`,
          [
            lead.id,
            lead.fullName,
            lead.workEmail,
            lead.businessName,
            lead.industry,
            lead.outlets,
            lead.brands,
            JSON.stringify(lead.requiredModules),
            lead.operationalChallenges,
            lead.consultationMethod,
            lead.recommendedTrack,
            lead.privacyConsent,
            lead.source,
            lead.status,
            lead.duplicateOf,
          ]
        )
        .catch(() => {
          // Recorded in JSON fallback; surface via health if PG disconnects
        });
    }

    return lead;
  }

  async listLeads(): Promise<MarketingLeadRecord[]> {
    const leads = (await this.load()).leads;
    return leads.map((l) => ({
      ...l,
      status: l.status || 'new',
      assignedTo: l.assignedTo ?? null,
      duplicateOf: l.duplicateOf ?? null,
      activities: Array.isArray(l.activities) ? l.activities : [],
      updatedAt: l.updatedAt || l.createdAt,
    }));
  }

  async updateLead(input: {
    leadId: string;
    status?: LeadStatus;
    assignedTo?: string | null;
    note?: string;
    actorUserId: string;
    actorRole: string;
  }): Promise<MarketingLeadRecord> {
    const s = await this.load();
    const lead = s.leads.find((l) => l.id === input.leadId);
    if (!lead) {
      throw Object.assign(new Error(`Lead not found: ${input.leadId}`), { statusCode: 404 });
    }
    const nowIso = new Date().toISOString();
    const changes: string[] = [];
    if (input.status && input.status !== lead.status) {
      changes.push(`status ${lead.status || 'new'} -> ${input.status}`);
      lead.status = input.status;
    }
    if (input.assignedTo !== undefined && input.assignedTo !== lead.assignedTo) {
      lead.assignedTo = input.assignedTo ? input.assignedTo.trim() : null;
      changes.push(`assignedTo -> ${lead.assignedTo || 'unassigned'}`);
    }
    const cleanNote = (input.note || '').trim();
    if (!Array.isArray(lead.activities)) lead.activities = [];
    if (changes.length > 0 || cleanNote) {
      lead.activities.unshift({
        id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        actorEmail: input.actorUserId,
        action: changes.length > 0 ? changes.join('; ') : 'lead.note_added',
        note: cleanNote || changes.join('; '),
        createdAt: nowIso,
      });
    }
    lead.updatedAt = nowIso;
    s.audit.push(
      recordAuditEvent({
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        tenantId: null,
        action: 'marketing.lead_updated',
        targetType: 'marketing_lead',
        targetId: lead.id,
        reason: cleanNote || changes.join('; ') || 'Updated lead record',
      })
    );
    await this.save(s);
    return lead;
  }

  async updateTenantStatus(input: {
    tenantId: string;
    status: PlatformTenant['status'];
    reason: string;
    actorUserId: string;
    actorRole: string;
  }): Promise<PlatformTenant> {
    const s = await this.load();
    const tenant = s.tenants.find((t) => t.id === input.tenantId);
    if (!tenant) {
      throw Object.assign(new Error(`Tenant not found: ${input.tenantId}`), { statusCode: 404 });
    }
    const prev = tenant.status;
    tenant.status = input.status;
    s.audit.push(
      recordAuditEvent({
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        tenantId: tenant.id,
        action: `tenant.status_${input.status}`,
        targetType: 'tenant',
        targetId: tenant.id,
        reason: `${prev} -> ${input.status}: ${input.reason}`,
      })
    );
    await this.save(s);
    await this.syncTenantToPg(tenant);
    return tenant;
  }

  async getTenantById(tenantId: string): Promise<PlatformTenant | null> {
    const s = await this.load();
    return s.tenants.find((t) => t.id === tenantId) || null;
  }

  async getActiveFeatureKeys(tenantId: string): Promise<string[]> {
    const s = await this.load();
    const now = Date.now();
    return KOJI_FEATURE_CATALOG.filter((f) =>
      hasEntitlement(s.entitlements, tenantId, f.key, now)
    ).map((f) => f.key);
  }
}
