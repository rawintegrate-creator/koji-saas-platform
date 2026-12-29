import fs from 'node:fs/promises';
import path from 'node:path';
import { KOJI_FEATURE_CATALOG } from './featureCatalog';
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
  releasedSnapshot: { releasedAt: string; version: string; hppIdr: number } | null;
  createdAt: string;
}

export interface PlatformState {
  tenants: PlatformTenant[];
  entitlements: TenantEntitlement[];
  rndProjects: RndProjectRecord[];
  audit: AuditEventRecord[];
}

const DEFAULT_STATE = (): PlatformState => {
  const now = Date.now();
  const baseFeatures = [
    'pos.cashier',
    'ordering.self_service',
    'orders.management',
    'customer.experience',
    'storefront.ecommerce',
    'kitchen.production',
    'menu.management',
    'inventory.management',
    'procurement.purchasing',
    'recipe.costing',
    'hr.employee',
    'workforce.attendance',
    'workforce.scheduling',
    'payroll.compensation',
    'finance.accounting',
    'crm.loyalty',
    'rnd.product_development',
  ];

  return {
    tenants: [
      {
        id: 'tenant-koji-space',
        slug: 'koji-space',
        name: 'KOJI SPACE',
        plan: 'enterprise',
        status: 'active',
        defaultLocale: 'EN',
        outlets: 3,
        createdAt: new Date().toISOString(),
      },
    ],
    entitlements: baseFeatures.map((key) => ({
      tenantId: 'tenant-koji-space',
      featureKey: key,
      source: 'plan',
      isEnabled: true,
      effectiveFrom: now - 1000,
      effectiveUntil: null,
    })),
    rndProjects: [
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
    audit: [],
  };
};

export class PlatformStore {
  private readonly filePath: string;
  private state: PlatformState | null = null;

  constructor(rootDir: string) {
    this.filePath = path.resolve(rootDir, 'data', 'platform-state.json');
  }

  get storageMode(): 'postgres-configured' | 'local-json-fallback' {
    return process.env.DATABASE_URL?.trim() ? 'postgres-configured' : 'local-json-fallback';
  }

  private async load(): Promise<PlatformState> {
    if (this.state) return this.state;
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      this.state = JSON.parse(raw) as PlatformState;
    } catch {
      this.state = DEFAULT_STATE();
      await this.save(this.state);
    }
    return this.state;
  }

  private async save(next: PlatformState): Promise<void> {
    this.state = next;
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.writeFile(this.filePath, JSON.stringify(next, null, 2), 'utf8');
  }

  async getHealth() {
    const s = await this.load();
    return {
      ok: true,
      storageMode: this.storageMode,
      catalogCount: KOJI_FEATURE_CATALOG.length,
      tenantCount: s.tenants.length,
      entitlementCount: s.entitlements.length,
      rndProjectCount: s.rndProjects.length,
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
    const ev = recordAuditEvent({
      actorUserId: input.actorUserId,
      actorRole: input.actorRole,
      tenantId: tenant.id,
      action: 'tenant.created',
      targetType: 'tenant',
      targetId: tenant.id,
      reason: `Provisioned tenant ${tenant.name}`,
    });
    s.audit.push(ev);
    await this.save(s);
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
      effectiveUntil: null,
    };
    if (idx >= 0) s.entitlements[idx] = rec;
    else s.entitlements.push(rec);

    const ev = recordAuditEvent({
      actorUserId: input.actorUserId,
      actorRole: input.actorRole,
      tenantId: input.tenantId,
      action: input.isEnabled ? 'entitlement.granted' : 'entitlement.revoked',
      targetType: 'entitlement',
      targetId: `${input.tenantId}:${input.featureKey}`,
      reason: input.reason,
    });
    s.audit.push(ev);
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
    proj.stage = 'released';
    proj.releasedSnapshot = {
      releasedAt: new Date().toISOString(),
      version: proj.version,
      hppIdr: proj.estimatedHppIdr,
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
    return proj;
  }
}
