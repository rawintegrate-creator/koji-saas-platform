import type {
  CustomerDisplayState,
  DeliveryDispatchRecord,
  DigitalScreenRecord,
  DiningTableRecord,
  OperationalRuleExecution,
  OperationalRuleGraph,
  OutletPhotoReport,
  PlatformFeatureFlag,
  PlatformSupportTicket,
  RndApprovalRecord,
  RndFormulaLine,
  RndFormulaVersion,
  RndIngredient,
  RndSensoryEvaluation,
  RndTrialBatch,
  RosterEventRecord,
  ShiftColumn,
  ShiftTaskCard,
  TenantQuotaRecord,
  TenantStorefrontConfig,
} from '../../server/platform/ecosystemStore';

export type {
  CustomerDisplayState,
  DeliveryDispatchRecord,
  DigitalScreenRecord,
  DiningTableRecord,
  OperationalRuleExecution,
  OperationalRuleGraph,
  OutletPhotoReport,
  PlatformFeatureFlag,
  PlatformSupportTicket,
  RndApprovalRecord,
  RndFormulaLine,
  RndFormulaVersion,
  RndIngredient,
  RndSensoryEvaluation,
  RndTrialBatch,
  RosterEventRecord,
  ShiftColumn,
  ShiftTaskCard,
  TenantQuotaRecord,
  TenantStorefrontConfig,
};

async function req<T>(url: string, init?: RequestInit, tenantId?: string): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (tenantId) headers['X-Koji-Tenant-Id'] = tenantId;
  const res = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: { ...headers, ...(init?.headers as Record<string, string> | undefined) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  return data as T;
}

// R&D Studio APIs
export const fetchRndIngredients = (tenantId?: string) =>
  req<{ ingredients: RndIngredient[] }>('/api/rnd/ingredients', undefined, tenantId);
export const createRndIngredient = (payload: Record<string, unknown>, tenantId?: string) =>
  req<{ ingredient: RndIngredient }>('/api/rnd/ingredients', { method: 'POST', body: JSON.stringify(payload) }, tenantId);
export const fetchFormulaVersions = (projectId: string, tenantId?: string) =>
  req<{ versions: RndFormulaVersion[] }>(`/api/rnd/projects/${encodeURIComponent(projectId)}/versions`, undefined, tenantId);
export const createFormulaVersion = (projectId: string, payload: Record<string, unknown>, tenantId?: string) =>
  req<{ version: RndFormulaVersion }>(`/api/rnd/projects/${encodeURIComponent(projectId)}/versions`, { method: 'POST', body: JSON.stringify(payload) }, tenantId);
export const fetchFormulaDiff = (projectId: string, fromId: string, toId: string, tenantId?: string) =>
  req<{ diff: { fromVersion: string; toVersion: string; hppDeltaIdr: number; fromHppIdr: number; toHppIdr: number; lineDiffs: { ingredientId: string; ingredientName: string; unit: string; fromQty: number; toQty: number; deltaQty: number; status: string }[] } }>(
    `/api/rnd/projects/${encodeURIComponent(projectId)}/diff?from=${encodeURIComponent(fromId)}&to=${encodeURIComponent(toId)}`,
    undefined,
    tenantId
  );
export const fetchRndTrials = (projectId: string, tenantId?: string) =>
  req<{ trials: RndTrialBatch[] }>(`/api/rnd/projects/${encodeURIComponent(projectId)}/trials`, undefined, tenantId);
export const createRndTrial = (projectId: string, payload: Record<string, unknown>, tenantId?: string) =>
  req<{ trial: RndTrialBatch }>(`/api/rnd/projects/${encodeURIComponent(projectId)}/trials`, { method: 'POST', body: JSON.stringify(payload) }, tenantId);
export const fetchRndEvaluations = (projectId: string, tenantId?: string) =>
  req<{ evaluations: RndSensoryEvaluation[] }>(`/api/rnd/projects/${encodeURIComponent(projectId)}/evaluations`, undefined, tenantId);
export const createRndEvaluation = (projectId: string, payload: Record<string, unknown>, tenantId?: string) =>
  req<{ evaluation: RndSensoryEvaluation }>(`/api/rnd/projects/${encodeURIComponent(projectId)}/evaluations`, { method: 'POST', body: JSON.stringify(payload) }, tenantId);
export const fetchRndApprovals = (projectId: string, tenantId?: string) =>
  req<{ approvals: RndApprovalRecord[] }>(`/api/rnd/projects/${encodeURIComponent(projectId)}/approvals`, undefined, tenantId);
export const submitRndApproval = (projectId: string, payload: Record<string, unknown>, tenantId?: string) =>
  req<{ approval: RndApprovalRecord }>(`/api/rnd/projects/${encodeURIComponent(projectId)}/approvals`, { method: 'POST', body: JSON.stringify(payload) }, tenantId);

// Dynamic Builders APIs
export const fetchShiftBoard = (tenantId?: string) =>
  req<{ columns: ShiftColumn[] }>('/api/builders/shifts', undefined, tenantId);
export const saveShiftBoard = (columns: ShiftColumn[], tenantId?: string) =>
  req<{ columns: ShiftColumn[] }>('/api/builders/shifts', { method: 'PUT', body: JSON.stringify({ columns }) }, tenantId);
export const fetchRosterEvents = (tenantId?: string) =>
  req<{ events: RosterEventRecord[] }>('/api/builders/roster', undefined, tenantId);
export const upsertRosterEvent = (payload: Record<string, unknown>, tenantId?: string) =>
  req<{ event: RosterEventRecord }>('/api/builders/roster', { method: 'POST', body: JSON.stringify(payload) }, tenantId);
export const fetchOperationalRules = (tenantId?: string) =>
  req<{ rules: OperationalRuleGraph[]; executions: OperationalRuleExecution[] }>('/api/builders/rules', undefined, tenantId);
export const saveOperationalRule = (payload: Record<string, unknown>, tenantId?: string) =>
  req<{ rule: OperationalRuleGraph }>('/api/builders/rules', { method: 'POST', body: JSON.stringify(payload) }, tenantId);
export const executeOperationalRule = (ruleId: string, payload: Record<string, unknown>, tenantId?: string) =>
  req<{ execution: OperationalRuleExecution }>(`/api/builders/rules/${encodeURIComponent(ruleId)}/execute`, { method: 'POST', body: JSON.stringify({ payload }) }, tenantId);
export const fetchPhotoReports = (tenantId?: string) =>
  req<{ reports: OutletPhotoReport[] }>('/api/builders/photo-reports', undefined, tenantId);
export const createPhotoReport = (payload: Record<string, unknown>, tenantId?: string) =>
  req<{ report: OutletPhotoReport }>('/api/builders/photo-reports', { method: 'POST', body: JSON.stringify(payload) }, tenantId);
export const reviewPhotoReport = (id: string, payload: { reviewStatus: 'approved' | 'action_required'; reviewNote: string }, tenantId?: string) =>
  req<{ report: OutletPhotoReport }>(`/api/builders/photo-reports/${encodeURIComponent(id)}/review`, { method: 'PATCH', body: JSON.stringify(payload) }, tenantId);

// Superadmin Ops APIs
export const fetchSupportTickets = () => req<{ tickets: PlatformSupportTicket[] }>('/api/platform/tickets');
export const createSupportTicket = (payload: Record<string, unknown>) =>
  req<{ ticket: PlatformSupportTicket }>('/api/platform/tickets', { method: 'POST', body: JSON.stringify(payload) });
export const updateSupportTicket = (id: string, status: PlatformSupportTicket['status']) =>
  req<{ ticket: PlatformSupportTicket }>(`/api/platform/tickets/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) });
export const fetchFeatureFlags = () => req<{ flags: PlatformFeatureFlag[] }>('/api/platform/flags');
export const upsertFeatureFlag = (payload: Record<string, unknown>) =>
  req<{ flag: PlatformFeatureFlag }>('/api/platform/flags', { method: 'PUT', body: JSON.stringify(payload) });
export const fetchTenantQuota = (tenantId: string) =>
  req<{ quota: TenantQuotaRecord }>(`/api/platform/quotas/${encodeURIComponent(tenantId)}`);
export const updateTenantQuota = (tenantId: string, payload: Partial<TenantQuotaRecord>) =>
  req<{ quota: TenantQuotaRecord }>(`/api/platform/quotas/${encodeURIComponent(tenantId)}`, { method: 'PUT', body: JSON.stringify(payload) });

// Enterprise Ops & Storefront/Display APIs
export const fetchDiningTables = (tenantId?: string) =>
  req<{ tables: DiningTableRecord[] }>('/api/enterprise/tables', undefined, tenantId);
export const upsertDiningTable = (payload: Record<string, unknown>, tenantId?: string) =>
  req<{ table: DiningTableRecord }>('/api/enterprise/tables', { method: 'POST', body: JSON.stringify(payload) }, tenantId);
export const fetchDispatches = (tenantId?: string) =>
  req<{ dispatches: DeliveryDispatchRecord[] }>('/api/enterprise/dispatch', undefined, tenantId);
export const createDispatch = (payload: Record<string, unknown>, tenantId?: string) =>
  req<{ dispatch: DeliveryDispatchRecord }>('/api/enterprise/dispatch', { method: 'POST', body: JSON.stringify(payload) }, tenantId);
export const fetchDigitalScreens = (tenantId?: string) =>
  req<{ screens: DigitalScreenRecord[] }>('/api/enterprise/screens', undefined, tenantId);
export const fetchStorefrontConfig = (tenantId?: string) =>
  req<{ config: TenantStorefrontConfig }>('/api/enterprise/storefront-config', undefined, tenantId);
export const saveStorefrontConfig = (payload: Record<string, unknown>, tenantId?: string) =>
  req<{ config: TenantStorefrontConfig }>('/api/enterprise/storefront-config', { method: 'PUT', body: JSON.stringify(payload) }, tenantId);
export const fetchCustomerDisplay = (tenantId?: string) =>
  req<{ display: CustomerDisplayState }>('/api/enterprise/customer-display', undefined, tenantId);
export const syncCustomerDisplay = (payload: { terminalId: string; items: { name: string; qty: number; priceIdr: number }[]; status: CustomerDisplayState['status'] }, tenantId?: string) =>
  req<{ display: CustomerDisplayState }>('/api/enterprise/customer-display', { method: 'PUT', body: JSON.stringify(payload) }, tenantId);
