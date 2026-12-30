import path from 'node:path';
import { readAuthoritativeStore, writeAuthoritativeStore } from '../db/pgDocumentStore';
import { recordAuditEvent } from './auditLog';

export interface RndIngredient {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  supplier: string;
  unit: 'g' | 'kg' | 'ml' | 'l' | 'pcs';
  unitCostIdr: number;
  allergens: string[];
  caloriesPer100: number;
  provenanceStatus: 'supplier_spec' | 'lab_verified' | 'user_provided';
  createdAt: string;
}

export interface RndFormulaLine {
  ingredientId: string;
  ingredientName: string;
  quantity: number;
  unit: 'g' | 'kg' | 'ml' | 'l' | 'pcs';
  unitCostIdr: number;
  isSubRecipe: boolean;
}

export interface RndFormulaVersion {
  id: string;
  tenantId: string;
  projectId: string;
  versionLabel: string;
  changeReason: string;
  baseBatchYield: number;
  yieldUnit: 'portions' | 'g' | 'ml' | 'kg' | 'l';
  packagingCostPerUnitIdr: number;
  lines: RndFormulaLine[];
  totalBatchCostIdr: number;
  calculatedHppPerUnitIdr: number;
  authorEmail: string;
  createdAt: string;
}

export interface RndTrialBatch {
  id: string;
  tenantId: string;
  projectId: string;
  versionId: string;
  batchCode: string;
  plannedQty: number;
  actualQty: number;
  wasteQty: number;
  yieldPct: number;
  notes: string;
  status: 'in_progress' | 'passed' | 'needs_revision' | 'rejected';
  operatorEmail: string;
  stockDeducted: false; // Hard invariant: R&D trials never auto-deduct live production stock
  createdAt: string;
}

export interface RndSensoryEvaluation {
  id: string;
  tenantId: string;
  projectId: string;
  trialBatchId: string;
  evaluatorEmail: string;
  taste: number;
  aroma: number;
  texture: number;
  appearance: number;
  overallScore: number;
  notes: string;
  createdAt: string;
}

export interface RndApprovalRecord {
  id: string;
  tenantId: string;
  projectId: string;
  versionId: string;
  decision: 'approved' | 'revision_requested' | 'rejected';
  reviewerEmail: string;
  reviewerRole: string;
  reason: string;
  shelfLifeDays?: number;
  packagingSpec?: string;
  createdAt: string;
}

export interface ShiftTaskCard {
  id: string;
  title: string;
  division: string;
  isMandatory: boolean;
  isSystemCore: boolean;
  requiresPhoto: boolean;
}

export interface ShiftColumn {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  hasClosingCheckpoint: boolean;
  cards: ShiftTaskCard[];
}

export interface RosterEventRecord {
  id: string;
  tenantId: string;
  title: string;
  staffName: string;
  role: string;
  outlet: string;
  start: string;
  end: string;
}

export interface OperationalRuleGraph {
  id: string;
  tenantId: string;
  name: string;
  enabled: boolean;
  version: number;
  nodes: { id: string; type?: string; position: { x: number; y: number }; data: Record<string, unknown> }[];
  edges: { id: string; source: string; target: string; label?: string }[];
  updatedBy: string;
  updatedAt: string;
}

export interface OperationalRuleExecution {
  id: string;
  tenantId: string;
  ruleId: string;
  ruleName: string;
  triggeredBy: string;
  inputPayload: Record<string, unknown>;
  matched: boolean;
  actionsExecuted: string[];
  executedAt: string;
}

export interface OutletPhotoReport {
  id: string;
  tenantId: string;
  outlet: string;
  category: 'opening_inspection' | 'closing_inspection' | 'hygiene_audit' | 'maintenance';
  summary: string;
  checklistPassed: boolean;
  photoRef: string;
  submittedBy: string;
  reviewStatus: 'pending' | 'approved' | 'action_required';
  reviewedBy: string | null;
  reviewNote: string | null;
  createdAt: string;
}

export interface PlatformSupportTicket {
  id: string;
  tenantId: string;
  subject: string;
  priority: 'low' | 'normal' | 'high' | 'critical';
  category: 'billing' | 'technical' | 'entitlement' | 'security';
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  createdBy: string;
  createdAt: string;
}

export interface PlatformFeatureFlag {
  key: string;
  enabled: boolean;
  rolloutPercentage: number;
  notes: string;
  updatedAt: string;
}

export interface TenantQuotaRecord {
  tenantId: string;
  maxOutlets: number;
  maxUsers: number;
  maxStorageMb: number;
  maxAiCallsMonthly: number;
}

export interface DiningTableRecord {
  id: string;
  tenantId: string;
  code: string;
  zone: string;
  seats: number;
  status: 'available' | 'occupied' | 'reserved' | 'cleaning';
  guestName?: string;
}

export interface DeliveryDispatchRecord {
  id: string;
  tenantId: string;
  orderRef: string;
  zone: string;
  courierName: string;
  feeIdr: number;
  status: 'queued' | 'assigned' | 'in_transit' | 'delivered' | 'failed';
  updatedAt: string;
}

export interface DigitalScreenRecord {
  id: string;
  tenantId: string;
  name: string;
  type: 'menu_board' | 'queue_display' | 'promo_screen';
  outlet: string;
  playlistName: string;
  online: boolean;
  lastHeartbeatAt: string;
}

export interface TenantStorefrontConfig {
  tenantId: string;
  domain: string;
  brandName: string;
  primaryColor: string;
  tagline: string;
  kioskEnabled: boolean;
  customerDisplayEnabled: boolean;
  updatedAt: string;
}

export interface CustomerDisplayState {
  tenantId: string;
  terminalId: string;
  items: { name: string; qty: number; priceIdr: number }[];
  totalIdr: number;
  status: 'idle' | 'ringing' | 'awaiting_payment' | 'paid';
  updatedAt: string;
}

interface EcosystemState {
  rndIngredients: RndIngredient[];
  rndVersions: RndFormulaVersion[];
  rndTrials: RndTrialBatch[];
  rndEvaluations: RndSensoryEvaluation[];
  rndApprovals: RndApprovalRecord[];
  shiftBoards: Record<string, ShiftColumn[]>;
  rosterEvents: RosterEventRecord[];
  operationalRules: OperationalRuleGraph[];
  ruleExecutions: OperationalRuleExecution[];
  photoReports: OutletPhotoReport[];
  supportTickets: PlatformSupportTicket[];
  featureFlags: PlatformFeatureFlag[];
  quotas: Record<string, TenantQuotaRecord>;
  tables: DiningTableRecord[];
  dispatches: DeliveryDispatchRecord[];
  screens: DigitalScreenRecord[];
  storefrontConfigs: Record<string, TenantStorefrontConfig>;
  customerDisplays: Record<string, CustomerDisplayState>;
}

const DEFAULT_SHIFT_COLUMNS = (): ShiftColumn[] => [
  {
    id: 'shift-1',
    name: 'Shift 1 · Opening',
    startTime: '07:00',
    endTime: '14:30',
    hasClosingCheckpoint: false,
    cards: [
      { id: 'card-dial', title: 'Espresso Dial-In & Calibration', division: 'Bar', isMandatory: true, isSystemCore: false, requiresPhoto: false },
      { id: 'card-float', title: 'Opening Cashier Float Count', division: 'Cashier', isMandatory: true, isSystemCore: true, requiresPhoto: false },
      { id: 'card-open-photo', title: 'Bar & Floor Hygiene Photo Check', division: 'General', isMandatory: true, isSystemCore: false, requiresPhoto: true },
    ],
  },
  {
    id: 'shift-2',
    name: 'Shift 2 · Overlap',
    startTime: '12:00',
    endTime: '19:30',
    hasClosingCheckpoint: false,
    cards: [
      { id: 'card-handover', title: 'Mid-Shift Prep & Stock Handover', division: 'Kitchen', isMandatory: true, isSystemCore: true, requiresPhoto: false },
      { id: 'card-qc', title: 'Quality Control & Pastry Restock', division: 'Bar', isMandatory: false, isSystemCore: false, requiresPhoto: false },
    ],
  },
  {
    id: 'shift-3',
    name: 'Shift 3 · Closing',
    startTime: '15:30',
    endTime: '23:00',
    hasClosingCheckpoint: true,
    cards: [
      { id: 'card-opname', title: 'Daily Critical Stock Opname', division: 'Inventory', isMandatory: true, isSystemCore: true, requiresPhoto: false },
      { id: 'card-close', title: 'Final Cashier Reconciliation & Closing', division: 'Cashier', isMandatory: true, isSystemCore: true, requiresPhoto: true },
    ],
  },
];

const isCleanProduction = () =>
  process.env.NODE_ENV === 'production' && process.env.KOJI_ALLOW_DEMO_SEEDS !== 'true';

function defaultState(): EcosystemState {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  if (isCleanProduction()) {
    return {
      rndIngredients: [],
      rndVersions: [],
      rndTrials: [],
      rndEvaluations: [],
      rndApprovals: [],
      shiftBoards: {
        'tenant-koji-space': DEFAULT_SHIFT_COLUMNS(),
      },
      rosterEvents: [],
      operationalRules: [],
      ruleExecutions: [],
      photoReports: [],
      supportTickets: [],
      featureFlags: [
        { key: 'rnd.formula_diff_v2', enabled: true, rolloutPercentage: 100, notes: 'Side-by-side formula diff engine', updatedAt: nowIso },
        { key: 'builders.xyflow_rules', enabled: true, rolloutPercentage: 100, notes: 'Visual React Flow operational rules', updatedAt: nowIso },
        { key: 'kiosk.dual_screen_sse', enabled: true, rolloutPercentage: 100, notes: 'POS to Customer Display sync', updatedAt: nowIso },
      ],
      quotas: {
        'tenant-koji-space': { tenantId: 'tenant-koji-space', maxOutlets: 10, maxUsers: 75, maxStorageMb: 10240, maxAiCallsMonthly: 2000 },
      },
      tables: [],
      dispatches: [],
      screens: [],
      storefrontConfigs: {},
      customerDisplays: {},
    };
  }
  return {
    rndIngredients: [
      { id: 'ing-1', tenantId: 'tenant-koji-space', code: 'ING-MTC', name: 'Ceremonial Uji Matcha Powder', supplier: 'Kyoto Tea Imports', unit: 'g', unitCostIdr: 1450, allergens: [], caloriesPer100: 324, provenanceStatus: 'lab_verified', createdAt: nowIso },
      { id: 'ing-2', tenantId: 'tenant-koji-space', code: 'ING-OAT', name: 'Barista Oat Milk', supplier: 'Nordic Oat Co.', unit: 'ml', unitCostIdr: 42, allergens: ['Gluten (Oats)'], caloriesPer100: 59, provenanceStatus: 'supplier_spec', createdAt: nowIso },
      { id: 'ing-3', tenantId: 'tenant-koji-space', code: 'ING-CRM', name: 'Whipping Cream 35%', supplier: 'Alpine Dairy', unit: 'ml', unitCostIdr: 85, allergens: ['Dairy'], caloriesPer100: 340, provenanceStatus: 'supplier_spec', createdAt: nowIso },
      { id: 'ing-4', tenantId: 'tenant-koji-space', code: 'ING-SYR', name: 'Organic Cane Syrup', supplier: 'Local Craft Mill', unit: 'ml', unitCostIdr: 22, allergens: [], caloriesPer100: 260, provenanceStatus: 'user_provided', createdAt: nowIso },
    ],
    rndVersions: [
      {
        id: 'ver-rnd-101-v1',
        tenantId: 'tenant-koji-space',
        projectId: 'rnd-001',
        versionLabel: '3.1',
        changeReason: 'Initial baseline matcha cream ratio',
        baseBatchYield: 1,
        yieldUnit: 'portions',
        packagingCostPerUnitIdr: 1400,
        lines: [
          { ingredientId: 'ing-1', ingredientName: 'Ceremonial Uji Matcha Powder', quantity: 4, unit: 'g', unitCostIdr: 1450, isSubRecipe: false },
          { ingredientId: 'ing-2', ingredientName: 'Barista Oat Milk', quantity: 140, unit: 'ml', unitCostIdr: 42, isSubRecipe: false },
          { ingredientId: 'ing-3', ingredientName: 'Whipping Cream 35%', quantity: 35, unit: 'ml', unitCostIdr: 85, isSubRecipe: false },
        ],
        totalBatchCostIdr: 14655,
        calculatedHppPerUnitIdr: 16055,
        authorEmail: 'rnd@tenant.local',
        createdAt: nowIso,
      },
      {
        id: 'ver-rnd-101-v2',
        tenantId: 'tenant-koji-space',
        projectId: 'rnd-001',
        versionLabel: '3.2',
        changeReason: 'Reduced cream foam to 25ml and balanced sweetness for target 70% margin',
        baseBatchYield: 1,
        yieldUnit: 'portions',
        packagingCostPerUnitIdr: 1400,
        lines: [
          { ingredientId: 'ing-1', ingredientName: 'Ceremonial Uji Matcha Powder', quantity: 3.5, unit: 'g', unitCostIdr: 1450, isSubRecipe: false },
          { ingredientId: 'ing-2', ingredientName: 'Barista Oat Milk', quantity: 145, unit: 'ml', unitCostIdr: 42, isSubRecipe: false },
          { ingredientId: 'ing-3', ingredientName: 'Whipping Cream 35%', quantity: 25, unit: 'ml', unitCostIdr: 85, isSubRecipe: false },
          { ingredientId: 'ing-4', ingredientName: 'Organic Cane Syrup', quantity: 15, unit: 'ml', unitCostIdr: 22, isSubRecipe: false },
        ],
        totalBatchCostIdr: 13620,
        calculatedHppPerUnitIdr: 15020,
        authorEmail: 'rnd@tenant.local',
        createdAt: nowIso,
      },
    ],
    rndTrials: [
      {
        id: 'trial-1',
        tenantId: 'tenant-koji-space',
        projectId: 'rnd-001',
        versionId: 'ver-rnd-101-v2',
        batchCode: 'TB-2026-014',
        plannedQty: 10,
        actualQty: 9.6,
        wasteQty: 0.4,
        yieldPct: 96,
        notes: 'Foam held 18 minutes at 4C; zero clumping when whisked at 72C.',
        status: 'passed',
        operatorEmail: 'rnd@tenant.local',
        stockDeducted: false,
        createdAt: nowIso,
      },
    ],
    rndEvaluations: [
      {
        id: 'eval-1',
        tenantId: 'tenant-koji-space',
        projectId: 'rnd-001',
        trialBatchId: 'trial-1',
        evaluatorEmail: 'qa@tenant.local',
        taste: 5,
        aroma: 5,
        texture: 4,
        appearance: 5,
        overallScore: 4.75,
        notes: 'Clean umami finish, balanced foam viscosity.',
        createdAt: nowIso,
      },
    ],
    rndApprovals: [],
    shiftBoards: {
      'tenant-koji-space': DEFAULT_SHIFT_COLUMNS(),
    },
    rosterEvents: [
      { id: 'ros-1', tenantId: 'tenant-koji-space', title: 'Opening Shift · Bar Lead', staffName: 'Raka Pratama', role: 'Barista', outlet: 'Main Outlet', start: `${today}T07:00:00`, end: `${today}T14:30:00` },
      { id: 'ros-2', tenantId: 'tenant-koji-space', title: 'Midday Shift · Cashier', staffName: 'Dina Kusuma', role: 'Cashier', outlet: 'Main Outlet', start: `${today}T12:00:00`, end: `${today}T19:30:00` },
      { id: 'ros-3', tenantId: 'tenant-koji-space', title: 'Closing Shift · Supervisor', staffName: 'Budi Santoso', role: 'Manager', outlet: 'Main Outlet', start: `${today}T15:30:00`, end: `${today}T23:00:00` },
    ],
    operationalRules: [
      {
        id: 'rule-stock-variance',
        tenantId: 'tenant-koji-space',
        name: 'Stock Opname Variance Escalation',
        enabled: true,
        version: 1,
        nodes: [
          { id: 'trigger-1', type: 'input', position: { x: 40, y: 80 }, data: { label: 'Trigger: Stock Opname Submitted', kind: 'trigger', event: 'inventory.opname_submitted' } },
          { id: 'cond-1', type: 'default', position: { x: 310, y: 80 }, data: { label: 'Condition: variancePct > 5', kind: 'condition', field: 'variancePct', operator: 'gt', threshold: 5 } },
          { id: 'act-1', type: 'output', position: { x: 600, y: 40 }, data: { label: 'Action: Require Manager Approval', kind: 'action', actionKey: 'require_manager_approval' } },
          { id: 'act-2', type: 'output', position: { x: 600, y: 140 }, data: { label: 'Action: Log Audit Alert', kind: 'action', actionKey: 'emit_audit_alert' } },
        ],
        edges: [
          { id: 'e1', source: 'trigger-1', target: 'cond-1', label: 'on submit' },
          { id: 'e2', source: 'cond-1', target: 'act-1', label: 'true' },
          { id: 'e3', source: 'cond-1', target: 'act-2', label: 'true' },
        ],
        updatedBy: 'system',
        updatedAt: nowIso,
      },
    ],
    ruleExecutions: [],
    photoReports: [
      {
        id: 'pr-1',
        tenantId: 'tenant-koji-space',
        outlet: 'Main Outlet',
        category: 'opening_inspection',
        summary: 'Espresso group heads flushed, sanitizer buckets verified, floor dry before opening.',
        checklistPassed: true,
        photoRef: 'evidence://opening-bar-0700.jpg',
        submittedBy: 'barista@tenant.local',
        reviewStatus: 'pending',
        reviewedBy: null,
        reviewNote: null,
        createdAt: nowIso,
      },
    ],
    supportTickets: [
      {
        id: 'TKT-1001',
        tenantId: 'tenant-koji-space',
        subject: 'Request enabling KOJI R&D Studio for seasonal beverage testing',
        priority: 'normal',
        category: 'entitlement',
        status: 'open',
        createdBy: 'owner@tenant.local',
        createdAt: nowIso,
      },
    ],
    featureFlags: [
      { key: 'rnd.formula_diff_v2', enabled: true, rolloutPercentage: 100, notes: 'Side-by-side formula diff engine', updatedAt: nowIso },
      { key: 'builders.xyflow_rules', enabled: true, rolloutPercentage: 100, notes: 'Visual React Flow operational rules', updatedAt: nowIso },
      { key: 'kiosk.dual_screen_sse', enabled: true, rolloutPercentage: 100, notes: 'POS to Customer Display sync', updatedAt: nowIso },
    ],
    quotas: {
      'tenant-koji-space': { tenantId: 'tenant-koji-space', maxOutlets: 10, maxUsers: 75, maxStorageMb: 10240, maxAiCallsMonthly: 2000 },
    },
    tables: [
      { id: 'tbl-1', tenantId: 'tenant-koji-space', code: 'T-01', zone: 'Indoor Main', seats: 4, status: 'occupied', guestName: 'Walk-in Party' },
      { id: 'tbl-2', tenantId: 'tenant-koji-space', code: 'T-02', zone: 'Indoor Main', seats: 2, status: 'available' },
      { id: 'tbl-3', tenantId: 'tenant-koji-space', code: 'T-03', zone: 'Terrace', seats: 6, status: 'reserved', guestName: 'Reservation 19:00' },
      { id: 'tbl-4', tenantId: 'tenant-koji-space', code: 'T-04', zone: 'Bar Counter', seats: 2, status: 'cleaning' },
    ],
    dispatches: [
      { id: 'dsp-1', tenantId: 'tenant-koji-space', orderRef: 'ORD-8821', zone: 'Zone A (0–3 km)', courierName: 'Internal Rider #2', feeIdr: 12000, status: 'in_transit', updatedAt: nowIso },
    ],
    screens: [
      { id: 'scr-1', tenantId: 'tenant-koji-space', name: 'Main Counter Menu Board', type: 'menu_board', outlet: 'Main Outlet', playlistName: 'All-Day Core Menu', online: true, lastHeartbeatAt: nowIso },
      { id: 'scr-2', tenantId: 'tenant-koji-space', name: 'Pickup Queue TV', type: 'queue_display', outlet: 'Main Outlet', playlistName: 'Live Order Ready Queue', online: true, lastHeartbeatAt: nowIso },
    ],
    storefrontConfigs: {
      'tenant-koji-space': {
        tenantId: 'tenant-koji-space',
        domain: 'storefront-demo.rawdigital.tech',
        brandName: 'Configured Tenant Brand',
        primaryColor: '#E85B19',
        tagline: 'Direct ordering, loyalty, and table service powered by KOJI.',
        kioskEnabled: true,
        customerDisplayEnabled: true,
        updatedAt: nowIso,
      },
    },
    customerDisplays: {},
  };
}

export class EcosystemStore {
  private readonly filePath: string;
  private state: EcosystemState | null = null;
  private writeLock: Promise<void> = Promise.resolve();

  constructor(rootDir: string) {
    this.filePath = path.resolve(rootDir, 'data', 'ecosystem-state.json');
  }

  private async load(): Promise<EcosystemState> {
    if (this.state) return this.state;
    const parsed = await readAuthoritativeStore<Partial<EcosystemState> | null>(this.filePath, null);
    if (parsed) {
      this.state = { ...defaultState(), ...parsed };
    } else {
      this.state = defaultState();
      await this.save(this.state);
    }
    return this.state;
  }

  private async save(next: EcosystemState): Promise<void> {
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

  // --- R&D STUDIO ---
  async listIngredients(tenantId: string): Promise<RndIngredient[]> {
    return (await this.load()).rndIngredients.filter((i) => i.tenantId === tenantId);
  }

  async createIngredient(tenantId: string, input: Omit<RndIngredient, 'id' | 'tenantId' | 'createdAt'>): Promise<RndIngredient> {
    const s = await this.load();
    const rec: RndIngredient = {
      ...input,
      id: `ing_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      tenantId,
      createdAt: new Date().toISOString(),
    };
    s.rndIngredients.unshift(rec);
    await this.save(s);
    return rec;
  }

  async listFormulaVersions(tenantId: string, projectId: string): Promise<RndFormulaVersion[]> {
    return (await this.load()).rndVersions.filter(
      (v) => v.tenantId === tenantId && v.projectId === projectId
    );
  }

  async createFormulaVersion(input: {
    tenantId: string;
    projectId: string;
    versionLabel: string;
    changeReason: string;
    baseBatchYield: number;
    yieldUnit: RndFormulaVersion['yieldUnit'];
    packagingCostPerUnitIdr: number;
    lines: RndFormulaLine[];
    authorEmail: string;
  }): Promise<RndFormulaVersion> {
    const s = await this.load();
    const totalBatchCostIdr = Math.round(
      input.lines.reduce((acc, line) => acc + line.quantity * line.unitCostIdr, 0)
    );
    const calculatedHppPerUnitIdr = Math.round(
      totalBatchCostIdr / Math.max(0.0001, input.baseBatchYield) + input.packagingCostPerUnitIdr
    );
    const rec: RndFormulaVersion = {
      id: `ver_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      tenantId: input.tenantId,
      projectId: input.projectId,
      versionLabel: input.versionLabel,
      changeReason: input.changeReason,
      baseBatchYield: input.baseBatchYield,
      yieldUnit: input.yieldUnit,
      packagingCostPerUnitIdr: input.packagingCostPerUnitIdr,
      lines: input.lines,
      totalBatchCostIdr,
      calculatedHppPerUnitIdr,
      authorEmail: input.authorEmail,
      createdAt: new Date().toISOString(),
    };
    s.rndVersions.push(rec);
    recordAuditEvent({
      actorUserId: input.authorEmail,
      actorRole: 'rnd',
      tenantId: input.tenantId,
      action: 'rnd.formula_version_created',
      targetType: 'rnd_formula_version',
      targetId: rec.id,
      reason: `v${rec.versionLabel}: ${rec.changeReason}`,
    });
    await this.save(s);
    return rec;
  }

  async diffFormulaVersions(tenantId: string, projectId: string, fromId: string, toId: string) {
    const versions = await this.listFormulaVersions(tenantId, projectId);
    const fromV = versions.find((v) => v.id === fromId);
    const toV = versions.find((v) => v.id === toId);
    if (!fromV || !toV) {
      throw Object.assign(new Error('Formula versions not found for diff comparison.'), { statusCode: 404 });
    }
    const keys = Array.from(
      new Set([
        ...fromV.lines.map((l) => l.ingredientId),
        ...toV.lines.map((l) => l.ingredientId),
      ])
    );
    const lineDiffs = keys.map((ingId) => {
      const a = fromV.lines.find((l) => l.ingredientId === ingId);
      const b = toV.lines.find((l) => l.ingredientId === ingId);
      return {
        ingredientId: ingId,
        ingredientName: b?.ingredientName || a?.ingredientName || ingId,
        unit: b?.unit || a?.unit || 'g',
        fromQty: a?.quantity ?? 0,
        toQty: b?.quantity ?? 0,
        deltaQty: Number(((b?.quantity ?? 0) - (a?.quantity ?? 0)).toFixed(3)),
        status: !a ? 'added' : !b ? 'removed' : a.quantity !== b.quantity ? 'changed' : 'unchanged',
      };
    });
    return {
      fromVersion: fromV.versionLabel,
      toVersion: toV.versionLabel,
      hppDeltaIdr: toV.calculatedHppPerUnitIdr - fromV.calculatedHppPerUnitIdr,
      fromHppIdr: fromV.calculatedHppPerUnitIdr,
      toHppIdr: toV.calculatedHppPerUnitIdr,
      lineDiffs,
    };
  }

  async listTrials(tenantId: string, projectId: string): Promise<RndTrialBatch[]> {
    return (await this.load()).rndTrials.filter(
      (t) => t.tenantId === tenantId && t.projectId === projectId
    );
  }

  async createTrial(input: {
    tenantId: string;
    projectId: string;
    versionId: string;
    batchCode: string;
    plannedQty: number;
    actualQty: number;
    wasteQty: number;
    notes: string;
    status: RndTrialBatch['status'];
    operatorEmail: string;
  }): Promise<RndTrialBatch> {
    const s = await this.load();
    const rec: RndTrialBatch = {
      ...input,
      id: `trial_${Date.now()}`,
      yieldPct: Number(((input.actualQty / Math.max(0.0001, input.plannedQty)) * 100).toFixed(1)),
      stockDeducted: false,
      createdAt: new Date().toISOString(),
    };
    s.rndTrials.unshift(rec);
    await this.save(s);
    return rec;
  }

  async listEvaluations(tenantId: string, projectId: string): Promise<RndSensoryEvaluation[]> {
    return (await this.load()).rndEvaluations.filter(
      (e) => e.tenantId === tenantId && e.projectId === projectId
    );
  }

  async createEvaluation(input: {
    tenantId: string;
    projectId: string;
    trialBatchId: string;
    evaluatorEmail: string;
    taste: number;
    aroma: number;
    texture: number;
    appearance: number;
    notes: string;
  }): Promise<RndSensoryEvaluation> {
    const s = await this.load();
    const overallScore = Number(((input.taste + input.aroma + input.texture + input.appearance) / 4).toFixed(2));
    const rec: RndSensoryEvaluation = {
      ...input,
      id: `eval_${Date.now()}`,
      overallScore,
      createdAt: new Date().toISOString(),
    };
    s.rndEvaluations.unshift(rec);
    await this.save(s);
    return rec;
  }

  async listApprovals(tenantId: string, projectId: string): Promise<RndApprovalRecord[]> {
    return (await this.load()).rndApprovals.filter(
      (a) => a.tenantId === tenantId && a.projectId === projectId
    );
  }

  async recordApproval(input: {
    tenantId: string;
    projectId: string;
    versionId: string;
    decision: RndApprovalRecord['decision'];
    reviewerEmail: string;
    reviewerRole: string;
    reason: string;
    shelfLifeDays?: number;
    packagingSpec?: string;
  }): Promise<RndApprovalRecord> {
    const s = await this.load();
    const ver = s.rndVersions.find((v) => v.id === input.versionId && v.tenantId === input.tenantId);
    if (!ver) {
      throw Object.assign(new Error('Target formula version not found for approval.'), { statusCode: 404 });
    }
    // Separation-of-duties guardrail: non-owner creator cannot self-approve their own formula
    if (
      input.decision === 'approved' &&
      ver.authorEmail.toLowerCase() === input.reviewerEmail.toLowerCase() &&
      input.reviewerRole !== 'owner'
    ) {
      throw Object.assign(
        new Error('Separation of duties: formula author cannot self-approve without Owner or independent QA review.'),
        { statusCode: 403 }
      );
    }
    const rec: RndApprovalRecord = {
      ...input,
      id: `appr_${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    s.rndApprovals.unshift(rec);
    recordAuditEvent({
      actorUserId: input.reviewerEmail,
      actorRole: input.reviewerRole,
      tenantId: input.tenantId,
      action: `rnd.approval_${input.decision}`,
      targetType: 'rnd_formula_version',
      targetId: input.versionId,
      reason: input.reason,
    });
    await this.save(s);
    return rec;
  }

  // --- DYNAMIC BUILDERS (SHIFT KANBAN, ROSTER, REACT FLOW RULES, PHOTO REPORTS) ---
  async getShiftBoard(tenantId: string): Promise<ShiftColumn[]> {
    const s = await this.load();
    return s.shiftBoards[tenantId] || DEFAULT_SHIFT_COLUMNS();
  }

  async saveShiftBoard(tenantId: string, columns: ShiftColumn[], actorEmail: string): Promise<ShiftColumn[]> {
    const s = await this.load();
    // System-core protection: prevent deleting all closing checkpoints
    const totalCoreCards = columns.flatMap((c) => c.cards).filter((card) => card.isSystemCore).length;
    if (totalCoreCards === 0) {
      throw Object.assign(
        new Error('Guardrail violation: at least one system-core operational checkpoint must remain assigned.'),
        { statusCode: 400 }
      );
    }
    s.shiftBoards[tenantId] = columns;
    recordAuditEvent({
      actorUserId: actorEmail,
      actorRole: 'manager',
      tenantId,
      action: 'builder.shift_board_saved',
      targetType: 'shift_board',
      targetId: tenantId,
      reason: `Saved ${columns.length} shift columns`,
    });
    await this.save(s);
    return columns;
  }

  async listRosterEvents(tenantId: string): Promise<RosterEventRecord[]> {
    return (await this.load()).rosterEvents.filter((e) => e.tenantId === tenantId);
  }

  async upsertRosterEvent(
    tenantId: string,
    input: Omit<RosterEventRecord, 'id' | 'tenantId'> & { id?: string }
  ): Promise<RosterEventRecord> {
    const s = await this.load();
    if (input.id) {
      const existing = s.rosterEvents.find((e) => e.id === input.id && e.tenantId === tenantId);
      if (existing) {
        Object.assign(existing, input);
        await this.save(s);
        return existing;
      }
    }
    const rec: RosterEventRecord = {
      ...input,
      id: input.id || `ros_${Date.now()}`,
      tenantId,
    };
    s.rosterEvents.push(rec);
    await this.save(s);
    return rec;
  }

  async listRules(tenantId: string): Promise<OperationalRuleGraph[]> {
    return (await this.load()).operationalRules.filter((r) => r.tenantId === tenantId);
  }

  async saveRule(
    tenantId: string,
    input: {
      id?: string;
      name: string;
      enabled: boolean;
      nodes: OperationalRuleGraph['nodes'];
      edges: OperationalRuleGraph['edges'];
      actorEmail: string;
    }
  ): Promise<OperationalRuleGraph> {
    // Graph validation: must have >= 1 trigger node, >= 1 action node, and valid edge references
    const nodeIds = new Set(input.nodes.map((n) => n.id));
    const hasTrigger = input.nodes.some((n) => n.data?.kind === 'trigger' || n.type === 'input');
    const hasAction = input.nodes.some((n) => n.data?.kind === 'action' || n.type === 'output');
    if (!hasTrigger || !hasAction) {
      throw Object.assign(
        new Error('Invalid rule graph: must contain at least one Trigger node and one Action node.'),
        { statusCode: 400 }
      );
    }
    for (const edge of input.edges) {
      if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
        throw Object.assign(new Error(`Invalid edge ${edge.id}: references unknown node.`), { statusCode: 400 });
      }
    }

    const s = await this.load();
    const existing = input.id
      ? s.operationalRules.find((r) => r.id === input.id && r.tenantId === tenantId)
      : null;

    if (existing) {
      existing.name = input.name;
      existing.enabled = input.enabled;
      existing.nodes = input.nodes;
      existing.edges = input.edges;
      existing.version += 1;
      existing.updatedBy = input.actorEmail;
      existing.updatedAt = new Date().toISOString();
      await this.save(s);
      return existing;
    }

    const rec: OperationalRuleGraph = {
      id: `rule_${Date.now()}`,
      tenantId,
      name: input.name,
      enabled: input.enabled,
      version: 1,
      nodes: input.nodes,
      edges: input.edges,
      updatedBy: input.actorEmail,
      updatedAt: new Date().toISOString(),
    };
    s.operationalRules.unshift(rec);
    await this.save(s);
    return rec;
  }

  /**
   * Real deterministic backend Operational Rules Graph Evaluator.
   * Evaluates Trigger -> Condition nodes against inputPayload and executes connected Action nodes.
   */
  async executeRule(
    tenantId: string,
    ruleId: string,
    inputPayload: Record<string, unknown>,
    actorEmail: string
  ): Promise<OperationalRuleExecution> {
    const s = await this.load();
    const rule = s.operationalRules.find((r) => r.id === ruleId && r.tenantId === tenantId);
    if (!rule) {
      throw Object.assign(new Error(`Operational rule not found: ${ruleId}`), { statusCode: 404 });
    }
    if (!rule.enabled) {
      throw Object.assign(new Error('Cannot execute a disabled operational rule.'), { statusCode: 400 });
    }

    const conditionNodes = rule.nodes.filter((n) => n.data?.kind === 'condition');
    let matched = true;
    for (const cNode of conditionNodes) {
      const field = String(cNode.data.field || '');
      const op = String(cNode.data.operator || 'gt');
      const threshold = Number(cNode.data.threshold ?? 0);
      const actual = Number(inputPayload[field] ?? 0);
      if (op === 'gt' && !(actual > threshold)) matched = false;
      if (op === 'gte' && !(actual >= threshold)) matched = false;
      if (op === 'lt' && !(actual < threshold)) matched = false;
      if (op === 'eq' && !(actual === threshold)) matched = false;
    }

    const actionsExecuted = matched
      ? rule.nodes
          .filter((n) => n.data?.kind === 'action' || n.type === 'output')
          .map((n) => String(n.data.actionKey || n.data.label || n.id))
      : [];

    const exec: OperationalRuleExecution = {
      id: `exec_${Date.now()}`,
      tenantId,
      ruleId: rule.id,
      ruleName: rule.name,
      triggeredBy: actorEmail,
      inputPayload,
      matched,
      actionsExecuted,
      executedAt: new Date().toISOString(),
    };
    s.ruleExecutions.unshift(exec);
    recordAuditEvent({
      actorUserId: actorEmail,
      actorRole: 'operator',
      tenantId,
      action: 'rules.executed',
      targetType: 'operational_rule',
      targetId: rule.id,
      reason: matched
        ? `Matched & ran: ${actionsExecuted.join(', ')}`
        : 'Evaluated condition: did not match threshold',
    });
    await this.save(s);
    return exec;
  }

  async listRuleExecutions(tenantId: string): Promise<OperationalRuleExecution[]> {
    return (await this.load()).ruleExecutions.filter((e) => e.tenantId === tenantId).slice(0, 50);
  }

  // --- PHOTO REPORTS ---
  async listPhotoReports(tenantId: string): Promise<OutletPhotoReport[]> {
    return (await this.load()).photoReports.filter((p) => p.tenantId === tenantId);
  }

  async createPhotoReport(
    tenantId: string,
    input: Omit<OutletPhotoReport, 'id' | 'tenantId' | 'reviewStatus' | 'reviewedBy' | 'reviewNote' | 'createdAt'>
  ): Promise<OutletPhotoReport> {
    const s = await this.load();
    const rec: OutletPhotoReport = {
      ...input,
      id: `pr_${Date.now()}`,
      tenantId,
      reviewStatus: 'pending',
      reviewedBy: null,
      reviewNote: null,
      createdAt: new Date().toISOString(),
    };
    s.photoReports.unshift(rec);
    await this.save(s);
    return rec;
  }

  async reviewPhotoReport(
    tenantId: string,
    reportId: string,
    input: { reviewStatus: 'approved' | 'action_required'; reviewNote: string; reviewerEmail: string }
  ): Promise<OutletPhotoReport> {
    const s = await this.load();
    const rec = s.photoReports.find((p) => p.id === reportId && p.tenantId === tenantId);
    if (!rec) throw Object.assign(new Error('Photo report not found.'), { statusCode: 404 });
    rec.reviewStatus = input.reviewStatus;
    rec.reviewedBy = input.reviewerEmail;
    rec.reviewNote = input.reviewNote;
    await this.save(s);
    return rec;
  }

  // --- SUPERADMIN OPS: SUPPORT TICKETS (DOMAIN 3), FEATURE FLAGS, QUOTAS ---
  async listSupportTickets(): Promise<PlatformSupportTicket[]> {
    return (await this.load()).supportTickets;
  }

  async createSupportTicket(input: Omit<PlatformSupportTicket, 'id' | 'status' | 'createdAt'>): Promise<PlatformSupportTicket> {
    const s = await this.load();
    const rec: PlatformSupportTicket = {
      ...input,
      id: `TKT-${1000 + s.supportTickets.length + 1}`,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    s.supportTickets.unshift(rec);
    await this.save(s);
    return rec;
  }

  async updateSupportTicketStatus(id: string, status: PlatformSupportTicket['status']): Promise<PlatformSupportTicket> {
    const s = await this.load();
    const t = s.supportTickets.find((x) => x.id === id);
    if (!t) throw Object.assign(new Error('Ticket not found.'), { statusCode: 404 });
    t.status = status;
    await this.save(s);
    return t;
  }

  async listFeatureFlags(): Promise<PlatformFeatureFlag[]> {
    return (await this.load()).featureFlags;
  }

  async upsertFeatureFlag(input: Omit<PlatformFeatureFlag, 'updatedAt'>): Promise<PlatformFeatureFlag> {
    const s = await this.load();
    const idx = s.featureFlags.findIndex((f) => f.key === input.key);
    const rec: PlatformFeatureFlag = { ...input, updatedAt: new Date().toISOString() };
    if (idx >= 0) s.featureFlags[idx] = rec;
    else s.featureFlags.unshift(rec);
    await this.save(s);
    return rec;
  }

  async getQuota(tenantId: string): Promise<TenantQuotaRecord> {
    const s = await this.load();
    return s.quotas[tenantId] || { tenantId, maxOutlets: 3, maxUsers: 25, maxStorageMb: 2048, maxAiCallsMonthly: 500 };
  }

  async updateQuota(quota: TenantQuotaRecord): Promise<TenantQuotaRecord> {
    const s = await this.load();
    s.quotas[quota.tenantId] = quota;
    await this.save(s);
    return quota;
  }

  // --- ENTERPRISE OPS (TABLES, DELIVERY DISPATCH, DIGITAL SCREENS, STOREFRONT & DUAL DISPLAY) ---
  async listTables(tenantId: string): Promise<DiningTableRecord[]> {
    return (await this.load()).tables.filter((t) => t.tenantId === tenantId);
  }

  async upsertTable(tenantId: string, input: Omit<DiningTableRecord, 'id' | 'tenantId'> & { id?: string }): Promise<DiningTableRecord> {
    const s = await this.load();
    if (input.id) {
      const existing = s.tables.find((t) => t.id === input.id && t.tenantId === tenantId);
      if (existing) {
        Object.assign(existing, input);
        await this.save(s);
        return existing;
      }
    }
    const rec: DiningTableRecord = { ...input, id: input.id || `tbl_${Date.now()}`, tenantId };
    s.tables.push(rec);
    await this.save(s);
    return rec;
  }

  async listDispatches(tenantId: string): Promise<DeliveryDispatchRecord[]> {
    return (await this.load()).dispatches.filter((d) => d.tenantId === tenantId);
  }

  async createDispatch(tenantId: string, input: Omit<DeliveryDispatchRecord, 'id' | 'tenantId' | 'updatedAt'>): Promise<DeliveryDispatchRecord> {
    const s = await this.load();
    const rec: DeliveryDispatchRecord = { ...input, id: `dsp_${Date.now()}`, tenantId, updatedAt: new Date().toISOString() };
    s.dispatches.unshift(rec);
    await this.save(s);
    return rec;
  }

  async listScreens(tenantId: string): Promise<DigitalScreenRecord[]> {
    return (await this.load()).screens.filter((sc) => sc.tenantId === tenantId);
  }

  async getStorefrontConfig(tenantId: string): Promise<TenantStorefrontConfig> {
    const s = await this.load();
    return (
      s.storefrontConfigs[tenantId] || {
        tenantId,
        domain: `${tenantId}.koji.store`,
        brandName: 'KOJI Tenant Storefront',
        primaryColor: '#E85B19',
        tagline: 'Direct ordering powered by KOJI',
        kioskEnabled: true,
        customerDisplayEnabled: true,
        updatedAt: new Date().toISOString(),
      }
    );
  }

  async saveStorefrontConfig(tenantId: string, input: Omit<TenantStorefrontConfig, 'tenantId' | 'updatedAt'>): Promise<TenantStorefrontConfig> {
    const s = await this.load();
    const rec: TenantStorefrontConfig = { ...input, tenantId, updatedAt: new Date().toISOString() };
    s.storefrontConfigs[tenantId] = rec;
    await this.save(s);
    return rec;
  }

  async updateCustomerDisplay(tenantId: string, payload: Omit<CustomerDisplayState, 'tenantId' | 'updatedAt'>): Promise<CustomerDisplayState> {
    const s = await this.load();
    const rec: CustomerDisplayState = { ...payload, tenantId, updatedAt: new Date().toISOString() };
    s.customerDisplays[tenantId] = rec;
    await this.save(s);
    return rec;
  }

  async getCustomerDisplay(tenantId: string): Promise<CustomerDisplayState> {
    const s = await this.load();
    return (
      s.customerDisplays[tenantId] || {
        tenantId,
        terminalId: 'POS-01',
        items: [],
        totalIdr: 0,
        status: 'idle',
        updatedAt: new Date().toISOString(),
      }
    );
  }
}
