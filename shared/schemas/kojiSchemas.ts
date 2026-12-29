import { z } from 'zod';

/**
 * Shared Zod Validation Schemas (Frontend React Hook Form + Backend Express APIs)
 * Enforces single source of truth across all 6 KOJI product experiences.
 */

// 1. KOJI R&D Studio Schemas
export const RndIngredientSchema = z.object({
  code: z.string().trim().min(2, 'Ingredient code required').max(32),
  name: z.string().trim().min(2, 'Ingredient name required').max(120),
  supplier: z.string().trim().min(1, 'Supplier reference required').max(120),
  unit: z.enum(['g', 'kg', 'ml', 'l', 'pcs']),
  unitCostIdr: z.coerce.number().min(0, 'Unit cost must be >= 0'),
  allergens: z.array(z.string().trim().min(1)).default([]),
  caloriesPer100: z.coerce.number().min(0).default(0),
  provenanceStatus: z.enum(['supplier_spec', 'lab_verified', 'user_provided']).default('supplier_spec'),
});

export const RndFormulaLineSchema = z.object({
  ingredientId: z.string().trim().min(1),
  ingredientName: z.string().trim().min(1),
  quantity: z.coerce.number().positive('Quantity must be > 0'),
  unit: z.enum(['g', 'kg', 'ml', 'l', 'pcs']),
  unitCostIdr: z.coerce.number().min(0),
  isSubRecipe: z.boolean().default(false),
});

export const RndFormulaVersionCreateSchema = z.object({
  versionLabel: z.string().trim().min(2, 'Version label required (e.g. 2.0)').max(24),
  changeReason: z.string().trim().min(3, 'Change reason is mandatory').max(300),
  baseBatchYield: z.coerce.number().positive('Batch yield must be > 0'),
  yieldUnit: z.enum(['portions', 'g', 'ml', 'kg', 'l']).default('portions'),
  packagingCostPerUnitIdr: z.coerce.number().min(0).default(0),
  lines: z.array(RndFormulaLineSchema).min(1, 'Formula requires at least one ingredient line'),
});

export const RndTrialBatchSchema = z.object({
  versionId: z.string().trim().min(1),
  batchCode: z.string().trim().min(2).max(40),
  plannedQty: z.coerce.number().positive(),
  actualQty: z.coerce.number().min(0),
  wasteQty: z.coerce.number().min(0).default(0),
  notes: z.string().trim().max(1000).default(''),
  status: z.enum(['in_progress', 'passed', 'needs_revision', 'rejected']).default('passed'),
});

export const RndSensoryEvaluationSchema = z.object({
  trialBatchId: z.string().trim().min(1),
  taste: z.coerce.number().min(1).max(5),
  aroma: z.coerce.number().min(1).max(5),
  texture: z.coerce.number().min(1).max(5),
  appearance: z.coerce.number().min(1).max(5),
  notes: z.string().trim().max(600).default(''),
});

export const RndApprovalDecisionSchema = z.object({
  versionId: z.string().trim().min(1),
  decision: z.enum(['approved', 'revision_requested', 'rejected']),
  reason: z.string().trim().min(3, 'Approval/rejection reason is mandatory').max(500),
  shelfLifeDays: z.coerce.number().int().min(1).max(730).optional(),
  packagingSpec: z.string().trim().max(300).optional(),
});

// 2. Dynamic Builders Schemas (Shift Kanban, FullCalendar Roster, React Flow Rules, Photo Reports)
export const ShiftTaskCardSchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(2).max(120),
  division: z.string().trim().min(1).max(40),
  isMandatory: z.boolean().default(true),
  isSystemCore: z.boolean().default(false),
  requiresPhoto: z.boolean().default(false),
});

export const ShiftColumnSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(2).max(60),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM'),
  hasClosingCheckpoint: z.boolean().default(false),
  cards: z.array(ShiftTaskCardSchema),
});

export const RosterEventSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(2).max(120),
  staffName: z.string().trim().min(2).max(80),
  role: z.string().trim().min(2).max(40),
  outlet: z.string().trim().min(1).max(80).default('Main Outlet'),
  start: z.string().min(8),
  end: z.string().min(8),
});

export const OperationalRuleGraphSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, 'Rule name required').max(120),
  enabled: z.boolean().default(true),
  nodes: z
    .array(
      z.object({
        id: z.string().min(1),
        type: z.string().optional(),
        position: z.object({ x: z.number(), y: z.number() }),
        data: z.record(z.string(), z.unknown()),
      })
    )
    .min(2, 'Rule graph must contain at least a Trigger and an Action node'),
  edges: z.array(
    z.object({
      id: z.string().min(1),
      source: z.string().min(1),
      target: z.string().min(1),
      label: z.string().optional(),
    })
  ),
});

export const PhotoReportCreateSchema = z.object({
  outlet: z.string().trim().min(1).max(80),
  category: z.enum(['opening_inspection', 'closing_inspection', 'hygiene_audit', 'maintenance']),
  summary: z.string().trim().min(4, 'Inspection summary required').max(600),
  checklistPassed: z.boolean().default(true),
  photoRef: z.string().trim().max(300).default('captured://shift-evidence'),
});

// 3. Superadmin Expansion Schemas
export const SupportTicketCreateSchema = z.object({
  tenantId: z.string().trim().min(1),
  subject: z.string().trim().min(3).max(160),
  priority: z.enum(['low', 'normal', 'high', 'critical']).default('normal'),
  category: z.enum(['billing', 'technical', 'entitlement', 'security']).default('technical'),
});

export const FeatureFlagUpdateSchema = z.object({
  key: z.string().trim().min(2).max(80),
  enabled: z.boolean(),
  rolloutPercentage: z.coerce.number().int().min(0).max(100),
  notes: z.string().trim().max(300).default(''),
});

// 4. Enterprise Operations & Multi-Tenant Storefront Schemas
export const DiningTableSchema = z.object({
  id: z.string().optional(),
  code: z.string().trim().min(1).max(24),
  zone: z.string().trim().min(1).max(40),
  seats: z.coerce.number().int().min(1).max(30),
  status: z.enum(['available', 'occupied', 'reserved', 'cleaning']).default('available'),
  guestName: z.string().trim().max(80).optional(),
});

export const DeliveryDispatchSchema = z.object({
  orderRef: z.string().trim().min(2).max(40),
  zone: z.string().trim().min(2).max(60),
  courierName: z.string().trim().min(2).max(80),
  feeIdr: z.coerce.number().min(0),
  status: z.enum(['queued', 'assigned', 'in_transit', 'delivered', 'failed']).default('assigned'),
});

export const StorefrontTenantConfigSchema = z.object({
  domain: z.string().trim().min(3).max(160),
  brandName: z.string().trim().min(2).max(100),
  primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Use 6-digit hex'),
  tagline: z.string().trim().max(180).default(''),
  kioskEnabled: z.boolean().default(true),
  customerDisplayEnabled: z.boolean().default(true),
});
