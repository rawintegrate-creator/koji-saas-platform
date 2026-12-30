/**
 * KOJI Master Feature Catalog — 35 Product Module Groups
 * Source of truth: KOJI_MASTER_FINAL.md Section 6 (6.1 - 6.35)
 */

export interface FeatureDefinition {
  moduleNumber: string;
  key: string;
  name: string;
  category:
    | 'commerce'
    | 'operations'
    | 'workforce'
    | 'finance'
    | 'growth'
    | 'enterprise'
    | 'platform'
    | 'rnd';
  requires?: string[];
}

export const KOJI_FEATURE_CATALOG: readonly FeatureDefinition[] = [
  { moduleNumber: '6.1', key: 'pos.cashier', name: 'POS & Cashier', category: 'commerce' },
  { moduleNumber: '6.2', key: 'ordering.self_service', name: 'Self Ordering', category: 'commerce', requires: ['menu.management'] },
  { moduleNumber: '6.3', key: 'orders.management', name: 'Order Management', category: 'commerce' },
  { moduleNumber: '6.4', key: 'customer.experience', name: 'Customer Experience', category: 'growth' },
  { moduleNumber: '6.5', key: 'storefront.ecommerce', name: 'E-Commerce / Tenant Storefront', category: 'commerce', requires: ['menu.management'] },
  { moduleNumber: '6.6', key: 'digital.screens', name: 'Digital Screens', category: 'commerce' },
  { moduleNumber: '6.7', key: 'kitchen.production', name: 'Kitchen & Production', category: 'operations', requires: ['orders.management'] },
  { moduleNumber: '6.8', key: 'tables.management', name: 'Table Management', category: 'operations' },
  { moduleNumber: '6.9', key: 'delivery.dispatch', name: 'Delivery & Dispatch', category: 'operations', requires: ['orders.management'] },
  { moduleNumber: '6.10', key: 'menu.management', name: 'Menu Management', category: 'commerce' },
  { moduleNumber: '6.11', key: 'inventory.management', name: 'Inventory Management', category: 'operations' },
  { moduleNumber: '6.12', key: 'procurement.purchasing', name: 'Procurement', category: 'operations', requires: ['inventory.management'] },
  { moduleNumber: '6.13', key: 'recipe.costing', name: 'Recipe & Costing', category: 'operations', requires: ['inventory.management'] },
  { moduleNumber: '6.14', key: 'warehouse.central_kitchen', name: 'Warehouse & Central Kitchen', category: 'operations', requires: ['inventory.management'] },
  { moduleNumber: '6.15', key: 'hr.employee', name: 'HR & Employee Management', category: 'workforce' },
  { moduleNumber: '6.16', key: 'workforce.attendance', name: 'Attendance', category: 'workforce', requires: ['hr.employee'] },
  { moduleNumber: '6.17', key: 'operations.photo_reports', name: 'Outlet Activity & Photo Reports', category: 'operations' },
  { moduleNumber: '6.18', key: 'workforce.scheduling', name: 'Workforce Scheduling & Shift Management', category: 'workforce', requires: ['hr.employee'] },
  { moduleNumber: '6.19', key: 'payroll.compensation', name: 'Payroll & Compensation', category: 'workforce', requires: ['hr.employee', 'workforce.attendance'] },
  { moduleNumber: '6.20', key: 'hr.discipline_sp', name: 'Employee Discipline & SP', category: 'workforce', requires: ['hr.employee'] },
  { moduleNumber: '6.21', key: 'finance.accounting', name: 'Finance & Accounting', category: 'finance' },
  { moduleNumber: '6.22', key: 'crm.loyalty', name: 'CRM & Loyalty', category: 'growth' },
  { moduleNumber: '6.23', key: 'marketing.campaigns', name: 'Marketing & Campaign Management', category: 'growth' },
  { moduleNumber: '6.24', key: 'portal.owner', name: 'Owner Portal', category: 'enterprise' },
  { moduleNumber: '6.25', key: 'portal.investor', name: 'Investor Portal', category: 'enterprise' },
  { moduleNumber: '6.26', key: 'hq.command_center', name: 'HQ Command Center', category: 'enterprise' },
  { moduleNumber: '6.27', key: 'franchise.management', name: 'Franchise Management', category: 'enterprise', requires: ['hq.command_center'] },
  { moduleNumber: '6.28', key: 'support.live_chat', name: 'Customer Support & Live Chat', category: 'growth' },
  { moduleNumber: '6.29', key: 'internal.communication', name: 'Internal Communication & Collaboration', category: 'workforce' },
  { moduleNumber: '6.30', key: 'integrations.enterprise', name: 'Enterprise Integration', category: 'enterprise' },
  { moduleNumber: '6.31', key: 'global.multi_country', name: 'Global / Multi-Country Management', category: 'enterprise' },
  { moduleNumber: '6.32', key: 'security.governance', name: 'Security & Governance', category: 'platform' },
  { moduleNumber: '6.33', key: 'ai.intelligence', name: 'KOJI AI Intelligence', category: 'platform' },
  { moduleNumber: '6.34', key: 'platform.superadmin', name: 'Platform Superadmin', category: 'platform' },
  { moduleNumber: '6.35', key: 'rnd.product_development', name: 'KOJI R&D — Product Development Studio', category: 'rnd', requires: ['recipe.costing'] },
] as const;

export type FeatureKey = (typeof KOJI_FEATURE_CATALOG)[number]['key'];

export const FEATURE_BY_KEY = new Map<string, FeatureDefinition>(
  KOJI_FEATURE_CATALOG.map((f) => [f.key, f])
);
