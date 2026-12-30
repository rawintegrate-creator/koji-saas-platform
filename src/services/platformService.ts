export interface PlatformFeatureDto {
  moduleNumber: string;
  key: string;
  name: string;
  category: string;
  requires?: string[];
}

export interface PlatformHealthDto {
  ok: boolean;
  storageMode: 'postgres-connected' | 'postgres-error-fallback' | 'local-json-fallback';
  catalogCount: number;
  tenantCount: number;
  entitlementCount: number;
  rndProjectCount: number;
  leadCount?: number;
}

export type LeadStatusDto =
  | 'new'
  | 'contacted'
  | 'qualified'
  | 'proposal_sent'
  | 'converted'
  | 'archived';

export interface LeadActivityDto {
  id: string;
  actorEmail: string;
  action: string;
  note: string;
  createdAt: string;
}

export interface PlatformLeadDto {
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
  status: LeadStatusDto;
  assignedTo: string | null;
  duplicateOf: string | null;
  activities: LeadActivityDto[];
  createdAt: string;
  updatedAt: string;
}

export interface PlatformMembershipDto {
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  tenantStatus: 'trial' | 'active' | 'suspended' | 'cancelled';
  plan: 'starter' | 'professional' | 'enterprise';
  outlets: number;
  tenantRole: string;
  allBranches: boolean;
}

export interface PlatformContextDto {
  authenticated: boolean;
  actor?: {
    id: string;
    name: string;
    email: string;
    role: string;
    area: string;
    platformRole: 'platform_owner' | 'tenant_user';
  };
  memberships?: PlatformMembershipDto[];
  activeTenantId?: string | null;
  activeTenant?: PlatformTenantDto | null;
  activeFeatureKeys?: string[];
  capabilities?: {
    canAccessPlatform: boolean;
    canAccessBackOffice: boolean;
    canAccessRnd: boolean;
    canAccessStaff: boolean;
  };
}

export interface NavBuilderItemDto {
  id: string;
  label: string;
  routeKey: string;
  featureKey: string;
  visible: boolean;
  order: number;
}

export interface FormFieldSchemaDto {
  id: string;
  label: string;
  fieldType: 'text' | 'number' | 'currency' | 'photo' | 'select' | 'textarea';
  required: boolean;
}

export interface PlatformTenantDto {
  id: string;
  slug: string;
  name: string;
  plan: 'starter' | 'professional' | 'enterprise';
  status: 'trial' | 'active' | 'suspended' | 'cancelled';
  defaultLocale: 'EN' | 'ID';
  outlets: number;
  createdAt: string;
}

export interface TenantEntitlementDto {
  tenantId: string;
  featureKey: string;
  source: 'plan' | 'addon' | 'override' | 'trial';
  isEnabled: boolean;
  effectiveFrom: number;
  effectiveUntil?: number | null;
}

export interface AuditEventDto {
  id: string;
  actorUserId: string;
  actorRole: string;
  tenantId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  reason?: string | null;
  createdAt: string;
}

export interface RndProjectDto {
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

async function authHeaders(
  resolveBearer?: () => Promise<string | null>,
  tenantId?: string
): Promise<HeadersInit> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (tenantId) headers['X-Koji-Tenant-Id'] = tenantId;
  if (resolveBearer) {
    const token = await resolveBearer();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function parseJsonOrThrow<T>(res: Response, fallback: string): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || fallback);
  return data as T;
}

export async function fetchPlatformHealth(): Promise<PlatformHealthDto> {
  const res = await fetch('/api/platform/health', { credentials: 'include' });
  return parseJsonOrThrow(res, 'Failed to load platform health');
}

export interface InfraProviderDto {
  provider: string;
  configured: boolean;
  mode: string;
  requiredEnvVars: string[];
  notes: string;
}

export async function fetchInfraStatus(
  resolveBearer?: () => Promise<string | null>
): Promise<{ providers: InfraProviderDto[] }> {
  const res = await fetch('/api/platform/infra-status', {
    credentials: 'include',
    headers: await authHeaders(resolveBearer),
  });
  return parseJsonOrThrow(res, 'Failed to load infrastructure status');
}

export async function provisionTenantUserAccount(
  tenantId: string,
  payload: { name: string; email: string; password: string; role: string; area?: string },
  resolveBearer?: () => Promise<string | null>
): Promise<{ user: { id: string; email: string; role: string; platformRole?: string } }> {
  const res = await fetch(`/api/platform/tenants/${encodeURIComponent(tenantId)}/users`, {
    method: 'POST',
    credentials: 'include',
    headers: await authHeaders(resolveBearer),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Failed to provision tenant user');
}

export async function fetchFeatureCatalog(): Promise<{ features: PlatformFeatureDto[]; total: number }> {
  const res = await fetch('/api/platform/catalog', { credentials: 'include' });
  return parseJsonOrThrow(res, 'Failed to load feature catalog');
}

export async function fetchTenants(resolveBearer?: () => Promise<string | null>): Promise<{ tenants: PlatformTenantDto[] }> {
  const res = await fetch('/api/platform/tenants', {
    credentials: 'include',
    headers: await authHeaders(resolveBearer),
  });
  return parseJsonOrThrow(res, 'Failed to load tenants');
}

export async function createTenant(
  payload: { name: string; slug: string; plan: PlatformTenantDto['plan'] },
  resolveBearer?: () => Promise<string | null>
): Promise<{ tenant: PlatformTenantDto }> {
  const res = await fetch('/api/platform/tenants', {
    method: 'POST',
    credentials: 'include',
    headers: await authHeaders(resolveBearer),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Failed to create tenant');
}

export async function fetchTenantEntitlements(
  tenantId: string,
  resolveBearer?: () => Promise<string | null>
): Promise<{ entitlements: TenantEntitlementDto[] }> {
  const res = await fetch(`/api/platform/tenants/${encodeURIComponent(tenantId)}/entitlements`, {
    credentials: 'include',
    headers: await authHeaders(resolveBearer),
  });
  return parseJsonOrThrow(res, 'Failed to load entitlements');
}

export async function updateTenantEntitlement(
  tenantId: string,
  payload: {
    featureKey: string;
    source: TenantEntitlementDto['source'];
    isEnabled: boolean;
    effectiveUntil?: number | null;
    reason: string;
  },
  resolveBearer?: () => Promise<string | null>
): Promise<{ entitlement: TenantEntitlementDto }> {
  const res = await fetch(`/api/platform/tenants/${encodeURIComponent(tenantId)}/entitlements`, {
    method: 'POST',
    credentials: 'include',
    headers: await authHeaders(resolveBearer),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Failed to update entitlement');
}

export async function updateTenantStatus(
  tenantId: string,
  payload: { status: PlatformTenantDto['status']; reason: string },
  resolveBearer?: () => Promise<string | null>
): Promise<{ tenant: PlatformTenantDto }> {
  const res = await fetch(`/api/platform/tenants/${encodeURIComponent(tenantId)}/status`, {
    method: 'PATCH',
    credentials: 'include',
    headers: await authHeaders(resolveBearer),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Failed to update tenant status');
}

export async function fetchPlatformContext(
  tenantId?: string,
  resolveBearer?: () => Promise<string | null>
): Promise<PlatformContextDto> {
  const headers = (await authHeaders(resolveBearer)) as Record<string, string>;
  if (tenantId) headers['X-Koji-Tenant-Id'] = tenantId;
  const res = await fetch('/api/platform/context', {
    credentials: 'include',
    headers,
  });
  return parseJsonOrThrow(res, 'Failed to resolve platform context');
}

export async function fetchPlatformLeads(
  resolveBearer?: () => Promise<string | null>
): Promise<{ leads: PlatformLeadDto[] }> {
  const res = await fetch('/api/platform/leads', {
    credentials: 'include',
    headers: await authHeaders(resolveBearer),
  });
  return parseJsonOrThrow(res, 'Failed to load Lead Inbox');
}

export async function updatePlatformLead(
  leadId: string,
  payload: { status?: LeadStatusDto; assignedTo?: string | null; note?: string },
  resolveBearer?: () => Promise<string | null>
): Promise<{ lead: PlatformLeadDto }> {
  const res = await fetch(`/api/platform/leads/${encodeURIComponent(leadId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: await authHeaders(resolveBearer),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Failed to update lead');
}

export async function fetchAuditEvents(
  tenantId?: string,
  resolveBearer?: () => Promise<string | null>
): Promise<{ events: AuditEventDto[] }> {
  const qs = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : '';
  const res = await fetch(`/api/platform/audit${qs}`, {
    credentials: 'include',
    headers: await authHeaders(resolveBearer),
  });
  return parseJsonOrThrow(res, 'Failed to load audit events');
}

export async function fetchRndProjects(
  tenantId = 'tenant-koji-space',
  resolveBearer?: () => Promise<string | null>
): Promise<{ projects: RndProjectDto[] }> {
  const res = await fetch(`/api/rnd/projects?tenantId=${encodeURIComponent(tenantId)}`, {
    credentials: 'include',
    headers: await authHeaders(resolveBearer),
  });
  return parseJsonOrThrow(res, 'Failed to load R&D projects');
}

export async function createRndProject(
  payload: {
    tenantId?: string;
    code: string;
    name: string;
    targetPriceIdr: number;
    estimatedHppIdr: number;
    allergens: string[];
  },
  resolveBearer?: () => Promise<string | null>
): Promise<{ project: RndProjectDto }> {
  const effectiveTenantId = payload.tenantId || 'tenant-koji-space';
  const res = await fetch('/api/rnd/projects', {
    method: 'POST',
    credentials: 'include',
    headers: await authHeaders(resolveBearer, effectiveTenantId),
    body: JSON.stringify({ ...payload, tenantId: effectiveTenantId }),
  });
  return parseJsonOrThrow(res, 'Failed to create R&D project');
}

export async function releaseRndProject(
  projectId: string,
  tenantId = 'tenant-koji-space',
  resolveBearer?: () => Promise<string | null>
): Promise<{ project: RndProjectDto }> {
  const res = await fetch(`/api/rnd/projects/${encodeURIComponent(projectId)}/release`, {
    method: 'POST',
    credentials: 'include',
    headers: await authHeaders(resolveBearer, tenantId),
    body: JSON.stringify({ tenantId }),
  });
  return parseJsonOrThrow(res, 'Failed to release R&D project');
}

export async function fetchNavigationConfig(
  tenantId = 'tenant-koji-space',
  resolveBearer?: () => Promise<string | null>
): Promise<{ items: NavBuilderItemDto[] }> {
  const res = await fetch(`/api/platform/builders/navigation?tenantId=${encodeURIComponent(tenantId)}`, {
    credentials: 'include',
    headers: await authHeaders(resolveBearer),
  });
  return parseJsonOrThrow(res, 'Failed to load navigation config');
}

export async function saveNavigationConfig(
  items: NavBuilderItemDto[],
  tenantId = 'tenant-koji-space',
  resolveBearer?: () => Promise<string | null>
): Promise<{ items: NavBuilderItemDto[] }> {
  const res = await fetch('/api/platform/builders/navigation', {
    method: 'PUT',
    credentials: 'include',
    headers: await authHeaders(resolveBearer),
    body: JSON.stringify({ tenantId, items }),
  });
  return parseJsonOrThrow(res, 'Failed to save navigation config');
}

export async function fetchFormSchema(
  tenantId = 'tenant-koji-space',
  resolveBearer?: () => Promise<string | null>
): Promise<{ fields: FormFieldSchemaDto[] }> {
  const res = await fetch(`/api/platform/builders/forms?tenantId=${encodeURIComponent(tenantId)}`, {
    credentials: 'include',
    headers: await authHeaders(resolveBearer),
  });
  return parseJsonOrThrow(res, 'Failed to load form schema');
}

export async function saveFormSchema(
  fields: FormFieldSchemaDto[],
  tenantId = 'tenant-koji-space',
  resolveBearer?: () => Promise<string | null>
): Promise<{ fields: FormFieldSchemaDto[] }> {
  const res = await fetch('/api/platform/builders/forms', {
    method: 'PUT',
    credentials: 'include',
    headers: await authHeaders(resolveBearer),
    body: JSON.stringify({ tenantId, fields }),
  });
  return parseJsonOrThrow(res, 'Failed to save form schema');
}

export interface MarketingLeadPayload {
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
  source?: string;
}

export interface MarketingLeadResponse {
  ok: boolean;
  leadId: string;
  receivedAt: string;
  storageMode: string;
}

export async function submitMarketingLead(
  payload: MarketingLeadPayload
): Promise<MarketingLeadResponse> {
  const res = await fetch('/api/platform/leads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Unable to submit consultation request');
}
