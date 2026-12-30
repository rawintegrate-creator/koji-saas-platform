import crypto from 'node:crypto';
import path from 'node:path';
import {
  readTenantAuthoritativeStore,
  writeTenantAuthoritativeStore,
} from '../db/pgDocumentStore';

export const PAGE_REGISTRY = [
  { routeKey: 'overview', label: 'Dashboard Overview', path: '/app', featureKey: 'portal.owner' },
  { routeKey: 'pos', label: 'POS & Cashier', path: '/app?tab=pos', featureKey: 'pos.cashier' },
  { routeKey: 'orders', label: 'Kitchen & Bar (KDS)', path: '/app?tab=orders', featureKey: 'kitchen.production' },
  { routeKey: 'floor', label: 'Table Floor Plan', path: '/app?tab=floor', featureKey: 'table.management' },
  { routeKey: 'products', label: 'Menu & Pricing Studio', path: '/app?tab=products', featureKey: 'menu.management' },
  { routeKey: 'warehouse', label: 'Inventory & Warehouse', path: '/app?tab=warehouse', featureKey: 'inventory.management' },
  { routeKey: 'procurement', label: 'Suppliers & PO', path: '/app?tab=procurement', featureKey: 'procurement.purchasing' },
  { routeKey: 'attendance', label: 'Attendance & GPS', path: '/app?tab=attendance', featureKey: 'workforce.attendance' },
  { routeKey: 'shifts', label: 'Shift Builder', path: '/builders', featureKey: 'workforce.scheduling' },
  { routeKey: 'payroll', label: 'Payroll & Compensation', path: '/app?tab=payroll', featureKey: 'payroll.compensation' },
  { routeKey: 'cashbook', label: 'Finance & Cashbook', path: '/app?tab=cashbook', featureKey: 'finance.accounting' },
  { routeKey: 'members', label: 'CRM & Loyalty', path: '/app?tab=members', featureKey: 'crm.loyalty' },
  { routeKey: 'enterprise', label: 'Enterprise Ops & Storefront', path: '/enterprise', featureKey: 'storefront.ecommerce' },
  { routeKey: 'rnd', label: 'KOJI R&D Studio', path: '/rnd', featureKey: 'rnd.product_development' },
  { routeKey: 'builders', label: 'Dynamic Builders', path: '/builders', featureKey: 'workforce.scheduling' },
  { routeKey: 'staff', label: 'Staff Mobile Hub', path: '/staff', featureKey: 'workforce.attendance' },
] as const;

export const ALLOWED_ROUTE_KEYS = new Set<string>(PAGE_REGISTRY.map((p) => p.routeKey));

export const ICON_REGISTRY = [
  'LayoutDashboard',
  'Store',
  'ChefHat',
  'UtensilsCrossed',
  'Package',
  'Truck',
  'Users',
  'Clock',
  'Wallet',
  'Heart',
  'FlaskConical',
  'Workflow',
  'Building2',
  'Smartphone',
  'Settings',
  'FileText',
  'ShieldCheck',
  'BarChart3',
] as const;

export const ALLOWED_ICONS = new Set<string>(ICON_REGISTRY);

export const HOST_EXTENSION_POINTS = [
  'outlet_report',
  'inspection',
  'task_checklist',
  'product_brief',
  'internal_request',
] as const;
export type HostExtensionPoint = (typeof HOST_EXTENSION_POINTS)[number];

export const ALLOWLISTED_FIELD_TYPES = [
  'text',
  'textarea',
  'number',
  'currency',
  'date',
  'time',
  'select',
  'multi-select',
  'checkbox',
  'toggle',
  'photo',
  'file',
  'signature',
  'reference',
  'computed',
] as const;
export type DynamicFieldType = (typeof ALLOWLISTED_FIELD_TYPES)[number];

export interface NavBuilderNode {
  id: string;
  label: string;
  routeKey: string;
  icon: string;
  featureKey: string;
  visibleRoles: string[];
  visibleOutlets?: string[];
  sortOrder: number;
  visible: boolean;
  children?: NavBuilderNode[];
}

export interface NavVersionRecord {
  versionNumber: number;
  status: 'draft' | 'published' | 'archived';
  items: NavBuilderNode[];
  impactSummary: { itemCount: number; groupCount: number; disabledCount: number };
  publishedBy: string;
  publishedAt: string;
}

export interface DynamicFormField {
  id: string;
  key: string;
  label: string;
  fieldType: DynamicFieldType;
  required: boolean;
  options?: string[];
  computedExpression?: string;
  conditionalOn?: { fieldKey: string; equals: string };
}

export interface DynamicFormVersion {
  id: string;
  versionNumber: number;
  status: 'draft' | 'published' | 'archived';
  fields: DynamicFormField[];
  publishedBy: string | null;
  publishedAt: string | null;
  createdAt: string;
}

export interface DynamicFormDefinition {
  id: string;
  tenantId: string;
  extensionPoint: HostExtensionPoint;
  name: string;
  piiSensitivity: 'public' | 'internal' | 'confidential' | 'restricted_pii';
  allowNihil: boolean;
  draftFields: DynamicFormField[];
  activeVersionId: string | null;
  versions: DynamicFormVersion[];
  createdAt: string;
  updatedAt: string;
}

export interface DynamicFormSubmission {
  id: string;
  tenantId: string;
  formId: string;
  formVersionId: string;
  schemaSnapshot: DynamicFormField[];
  answers: Record<string, unknown>;
  isNihil: boolean;
  submittedBy: string;
  createdAt: string;
}

export interface ShiftTaskV3 {
  id: string;
  title: string;
  description: string;
  divisionTag: string;
  functionNote: string;
  requirementNote: string;
  isMandatory: boolean;
  isSystemCore: boolean;
  priority: 'low' | 'normal' | 'high' | 'critical';
  dueTime: string;
  assigneeRole: string;
  requiresEvidence: boolean;
  sortOrder: number;
}

export interface ShiftColumnV3 {
  id: string;
  name: string;
  hours: string;
  closingCheckpoint: string;
  tasks: ShiftTaskV3[];
}

export interface ShiftExecutionLogV3 {
  id: string;
  shiftDate: string;
  schemaVersion: number;
  templateSnapshot: ShiftColumnV3[];
  completions: Array<{ taskId: string; done: boolean; note?: string }>;
  actorEmail: string;
  createdAt: string;
}

export interface BackofficeV3TenantState {
  navigation: {
    draft: NavBuilderNode[];
    published: NavVersionRecord | null;
    versions: NavVersionRecord[];
  };
  forms: DynamicFormDefinition[];
  formSubmissions: DynamicFormSubmission[];
  shifts: {
    version: number;
    columns: ShiftColumnV3[];
    executionLogs: ShiftExecutionLogV3[];
    updatedAt: string;
  };
}

const UNSAFE_TEXT_RE = /<|>|javascript:|data:text\/html|vbscript:|onerror=|onload=/i;
const SAFE_COMPUTED_RE = /^[0-9+\-*/().\s]+$/;
const FIELD_REF_RE = /\bfield\.[a-zA-Z_][a-zA-Z0-9_]*\b/g;

export function validateSafeComputedExpression(expr: string): { ok: true } | { ok: false; error: string } {
  const trimmed = String(expr || '').trim();
  if (!trimmed) return { ok: false, error: 'Computed expression cannot be empty.' };
  if (trimmed.length > 160) return { ok: false, error: 'Computed expression exceeds 160-character limit.' };
  const forbidden = /\b(eval|function|process|fetch|require|import|window|globalthis|document|constructor|prototype)\b/i;
  if (forbidden.test(trimmed)) {
    return { ok: false, error: 'Unsafe keyword rejected in computed expression.' };
  }
  const stripped = trimmed.replace(FIELD_REF_RE, '1');
  if (!SAFE_COMPUTED_RE.test(stripped)) {
    return { ok: false, error: 'Computed expression may only use numbers, field.<key> references, and + - * / ( ) operators.' };
  }
  return { ok: true };
}

export function validateNavNodes(nodes: NavBuilderNode[]): { ok: true; count: number; groups: number } | { ok: false; error: string } {
  if (!Array.isArray(nodes) || nodes.length === 0) {
    return { ok: false, error: 'Navigation must contain at least one item.' };
  }
  let count = 0;
  let groups = 0;
  const walk = (list: NavBuilderNode[], depth: number): string | null => {
    if (depth > 2) return 'Navigation nesting depth cannot exceed 2 levels.';
    for (const n of list) {
      if (!n.label || UNSAFE_TEXT_RE.test(n.label)) {
        return `Invalid or unsafe navigation label: "${n.label}".`;
      }
      if (!ALLOWED_ICONS.has(n.icon)) {
        return `Icon "${n.icon}" is not in ICON_REGISTRY (inline SVG/HTML is forbidden).`;
      }
      if (!ALLOWED_ROUTE_KEYS.has(n.routeKey) || UNSAFE_TEXT_RE.test(n.routeKey) || /^https?:/i.test(n.routeKey)) {
        return `Route key "${n.routeKey}" is not in PAGE_REGISTRY (arbitrary URLs are forbidden).`;
      }
      count += 1;
      if (Array.isArray(n.children) && n.children.length > 0) {
        groups += 1;
        const err = walk(n.children, depth + 1);
        if (err) return err;
      }
    }
    return null;
  };
  const err = walk(nodes, 1);
  if (err) return { ok: false, error: err };
  return { ok: true, count, groups };
}

export function validateFormFields(fields: DynamicFormField[]): { ok: true } | { ok: false; error: string } {
  if (!Array.isArray(fields) || fields.length === 0) {
    return { ok: false, error: 'Form must define at least one field.' };
  }
  const typeSet = new Set<string>(ALLOWLISTED_FIELD_TYPES);
  for (const f of fields) {
    if (!f.label || UNSAFE_TEXT_RE.test(f.label)) {
      return { ok: false, error: `Invalid field label: "${f.label}".` };
    }
    if (!typeSet.has(f.fieldType)) {
      return { ok: false, error: `Field type "${f.fieldType}" is not allowlisted.` };
    }
    if (f.fieldType === 'computed') {
      const check = validateSafeComputedExpression(f.computedExpression || '');
      if (!check.ok) return check;
    }
  }
  return { ok: true };
}

function defaultState(): BackofficeV3TenantState {
  const defaultNav: NavBuilderNode[] = [
    {
      id: 'nav-overview',
      label: 'Dashboard Overview',
      routeKey: 'overview',
      icon: 'LayoutDashboard',
      featureKey: 'portal.owner',
      visibleRoles: ['owner', 'manager', 'admin'],
      sortOrder: 1,
      visible: true,
    },
    {
      id: 'nav-ops',
      label: 'Operations',
      routeKey: 'pos',
      icon: 'Store',
      featureKey: 'pos.cashier',
      visibleRoles: ['owner', 'manager', 'kasir', 'barista'],
      sortOrder: 2,
      visible: true,
      children: [
        {
          id: 'nav-pos',
          label: 'POS & Cashier',
          routeKey: 'pos',
          icon: 'Store',
          featureKey: 'pos.cashier',
          visibleRoles: ['owner', 'manager', 'kasir'],
          sortOrder: 1,
          visible: true,
        },
        {
          id: 'nav-kds',
          label: 'Kitchen & Bar (KDS)',
          routeKey: 'orders',
          icon: 'ChefHat',
          featureKey: 'kitchen.production',
          visibleRoles: ['owner', 'manager', 'barista'],
          sortOrder: 2,
          visible: true,
        },
      ],
    },
    {
      id: 'nav-builders',
      label: 'Dynamic Builders',
      routeKey: 'builders',
      icon: 'Workflow',
      featureKey: 'workforce.scheduling',
      visibleRoles: ['owner', 'manager'],
      sortOrder: 3,
      visible: true,
    },
    {
      id: 'nav-rnd',
      label: 'KOJI R&D Studio',
      routeKey: 'rnd',
      icon: 'FlaskConical',
      featureKey: 'rnd.product_development',
      visibleRoles: ['owner', 'manager'],
      sortOrder: 4,
      visible: true,
    },
  ];

  const initialColumns: ShiftColumnV3[] = [
    {
      id: 'col-opening',
      name: 'Opening Shift',
      hours: '07:00 – 15:00',
      closingCheckpoint: 'Cash Drawer Handover',
      tasks: [
        {
          id: 'task-core-cash',
          title: 'Count & verify opening cash drawer',
          description: 'Mandatory float reconciliation before first sale',
          divisionTag: 'Cashier',
          functionNote: 'Financial control',
          requirementNote: 'Exact float count',
          isMandatory: true,
          isSystemCore: true,
          priority: 'critical',
          dueTime: '07:15',
          assigneeRole: 'kasir',
          requiresEvidence: false,
          sortOrder: 1,
        },
        {
          id: 'task-bar-calib',
          title: 'Calibrate espresso grinder & milk chiller',
          description: 'Check dose, yield, and 2–4°C temp',
          divisionTag: 'Bar',
          functionNote: 'Quality standard',
          requirementNote: 'Photo if out of range',
          isMandatory: true,
          isSystemCore: false,
          priority: 'high',
          dueTime: '07:30',
          assigneeRole: 'barista',
          requiresEvidence: true,
          sortOrder: 2,
        },
      ],
    },
    {
      id: 'col-closing',
      name: 'Closing Shift',
      hours: '15:00 – 23:00',
      closingCheckpoint: 'Z-Report & Lockup',
      tasks: [
        {
          id: 'task-core-zrep',
          title: 'Close shift register & submit Z-Report',
          description: 'Verify expected vs actual drawer balance',
          divisionTag: 'Cashier',
          functionNote: 'Daily close',
          requirementNote: 'Mandatory sign-off',
          isMandatory: true,
          isSystemCore: true,
          priority: 'critical',
          dueTime: '22:45',
          assigneeRole: 'kasir',
          requiresEvidence: false,
          sortOrder: 1,
        },
      ],
    },
  ];

  const now = new Date().toISOString();
  return {
    navigation: {
      draft: defaultNav,
      published: {
        versionNumber: 1,
        status: 'published',
        items: defaultNav,
        impactSummary: { itemCount: 5, groupCount: 1, disabledCount: 0 },
        publishedBy: 'system',
        publishedAt: now,
      },
      versions: [
        {
          versionNumber: 1,
          status: 'published',
          items: defaultNav,
          impactSummary: { itemCount: 5, groupCount: 1, disabledCount: 0 },
          publishedBy: 'system',
          publishedAt: now,
        },
      ],
    },
    forms: [],
    formSubmissions: [],
    shifts: {
      version: 1,
      columns: initialColumns,
      executionLogs: [],
      updatedAt: now,
    },
  };
}

export class BackofficeV3Store {
  private readonly baseFile: string;

  constructor(rootDir: string) {
    this.baseFile = path.resolve(rootDir, 'data', 'backoffice-v3-state.json');
  }

  async load(tenantId: string): Promise<BackofficeV3TenantState> {
    const loaded = await readTenantAuthoritativeStore<BackofficeV3TenantState | null>(
      this.baseFile,
      tenantId,
      null
    );
    if (!loaded || typeof loaded !== 'object') {
      const fresh = defaultState();
      await this.save(tenantId, fresh);
      return fresh;
    }
    return loaded;
  }

  async save(tenantId: string, state: BackofficeV3TenantState): Promise<void> {
    await writeTenantAuthoritativeStore(this.baseFile, tenantId, state);
  }

  newId(prefix: string): string {
    return `${prefix}-${crypto.randomBytes(5).toString('hex')}`;
  }
}
