/**
 * Canonical KOJI Enterprise Marketing Data Layer
 * Source of truth: KOJI_MASTER_FINAL.md (Sections 1–86)
 * Strictly English-only, tenant-neutral, zero invented prices or fabricated claims.
 */

export type ModuleCategoryId =
  | 'all'
  | 'front_of_house'
  | 'kitchen_supply'
  | 'workforce_ops'
  | 'finance_growth'
  | 'enterprise_rnd';

export interface CanonicalModuleItem {
  number: string;
  key: string;
  name: string;
  category: Exclude<ModuleCategoryId, 'all'>;
  summary: string;
  capabilities: string[];
  relationships: string[];
  useCase: string;
  iconAsset: string;
  previewExperience: DeviceExperienceId;
}

export type DeviceExperienceId =
  | 'backoffice'
  | 'pos'
  | 'kds'
  | 'rnd'
  | 'shift_builder'
  | 'nav_form_builder'
  | 'platform_control'
  | 'inventory'
  | 'analytics'
  | 'customer';

export const MODULE_CATEGORIES: { id: ModuleCategoryId; label: string; description: string }[] = [
  { id: 'all', label: 'All 35 Modules', description: 'Complete KOJI canonical operating taxonomy' },
  { id: 'front_of_house', label: 'Front of House', description: 'POS, self-ordering, orders, storefront & screens' },
  { id: 'kitchen_supply', label: 'Kitchen & Supply Chain', description: 'KDS, menu, inventory, procurement, costing & central kitchen' },
  { id: 'workforce_ops', label: 'Workforce & Operations', description: 'HR, attendance, dynamic shifts, photo reports & payroll' },
  { id: 'finance_growth', label: 'Finance & Growth', description: 'Accounting, CRM, loyalty, marketing & customer support' },
  { id: 'enterprise_rnd', label: 'Enterprise, AI & R&D', description: 'HQ, franchise, governance, Superadmin, AI & KOJI R&D' },
];

export const CANONICAL_MODULES: CanonicalModuleItem[] = [
  {
    number: '6.1',
    key: 'pos.cashier',
    name: 'POS & Cashier',
    category: 'front_of_house',
    summary: 'High-speed, idempotent checkout, multi-terminal sessions, cash drawer reconciliation, split bills, and controlled voids/refunds.',
    capabilities: ['Multi-terminal checkout & modifiers', 'Split bill & partial payments', '1x, 2x, or per-shift closing', 'Audited discounts, voids & refunds'],
    relationships: ['Menu Management', 'Order Management', 'Kitchen & Production', 'Finance & Accounting'],
    useCase: 'High-volume counter service, full-service dining, and multi-cashier peak shifts with strict closing reconciliation.',
    iconAsset: '/assets/icons/01-pos-cashier.svg',
    previewExperience: 'pos',
  },
  {
    number: '6.2',
    key: 'ordering.self_service',
    name: 'Self Ordering',
    category: 'front_of_house',
    summary: 'QR table ordering, kiosk flows, customer tablets, waiter handheld ordering, and live sold-out synchronization.',
    capabilities: ['QR table & seat association', 'Kiosk & handheld ordering', 'Real-time availability sync', 'Configurable pre/post payment'],
    relationships: ['Menu Management', 'Table Management', 'Order Management'],
    useCase: 'Reducing queue congestion during peak dining hours while keeping modifiers and dietary flags accurate.',
    iconAsset: '/assets/icons/02-self-ordering.svg',
    previewExperience: 'customer',
  },
  {
    number: '6.3',
    key: 'orders.management',
    name: 'Order Management',
    category: 'front_of_house',
    summary: 'Explicit state-machine lifecycle across dine-in, takeaway, pickup, delivery, and scheduled orders with full channel tagging.',
    capabilities: ['Unified omnichannel queue', 'State-machine order lifecycle', 'Partial fulfillment handling', 'Cancellation & refund controls'],
    relationships: ['POS & Cashier', 'Kitchen & Production', 'Delivery & Dispatch'],
    useCase: 'Consolidating dine-in, counter takeaway, web orders, and scheduled catering into one governed queue.',
    iconAsset: '/assets/icons/03-order-management.svg',
    previewExperience: 'pos',
  },
  {
    number: '6.4',
    key: 'customer.experience',
    name: 'Customer Experience',
    category: 'finance_growth',
    summary: 'Unified member accounts, saved addresses, favorites, reorder flows, live order tracking, and privacy consent controls.',
    capabilities: ['Member profiles & recovery', 'Live order status tracking', 'Points & voucher wallet', 'Feedback & complaint intake'],
    relationships: ['CRM & Loyalty', 'E-Commerce Storefront', 'Customer Support'],
    useCase: 'Giving guests a consistent brand-owned digital relationship across every outlet.',
    iconAsset: '/assets/icons/04-customer-experience.svg',
    previewExperience: 'customer',
  },
  {
    number: '6.5',
    key: 'storefront.ecommerce',
    name: 'E-Commerce / Tenant Storefront',
    category: 'front_of_house',
    summary: 'Tenant-branded web ordering portals with custom domains, outlet menus, promotions, SEO metadata, and PWA manifests.',
    capabilities: ['Tenant-owned domain & theme', 'Channel-specific menu & pricing', 'Campaign landing pages', 'Published snapshot integrity'],
    relationships: ['Menu Management', 'Order Management', 'Customer Experience'],
    useCase: 'Operating independent direct-to-consumer ordering websites per brand without mixing tenant identities.',
    iconAsset: '/assets/icons/05-ecommerce-storefront.svg',
    previewExperience: 'customer',
  },
  {
    number: '6.6',
    key: 'digital.screens',
    name: 'Digital Screens',
    category: 'front_of_house',
    summary: 'Registered digital menu boards, promotional TV displays, queue status screens, and pickup displays per outlet.',
    capabilities: ['Digital menu boards & playlists', 'Order-ready & queue screens', 'Device registration & heartbeat', 'Outlet-scoped content schedules'],
    relationships: ['Menu Management', 'Order Management', 'Kitchen & Production'],
    useCase: 'Keeping counter menu boards and pickup displays automatically aligned with active menu availability.',
    iconAsset: '/assets/icons/06-digital-screens.svg',
    previewExperience: 'kds',
  },
  {
    number: '6.7',
    key: 'kitchen.production',
    name: 'Kitchen & Production',
    category: 'kitchen_supply',
    summary: 'Station-routed Kitchen Display System (KDS), ticket timers, expo dispatch, course pacing, and batch production queues.',
    capabilities: ['Multi-station ticket routing', 'Preparation timers & priority', 'Expo & course coordination', 'Waste & rework reason logging'],
    relationships: ['Order Management', 'Recipe & Costing', 'Inventory Management'],
    useCase: 'Coordinating hot kitchen, espresso bar, pastry station, and expo pass without paper ticket bottlenecks.',
    iconAsset: '/assets/icons/07-kitchen-production.svg',
    previewExperience: 'kds',
  },
  {
    number: '6.8',
    key: 'tables.management',
    name: 'Table Management',
    category: 'front_of_house',
    summary: 'Interactive floor plans, table status tracking, reservations, waitlists, merge/split seating, and occupancy duration.',
    capabilities: ['Custom outlet floor plans', 'Reservation & deposit rules', 'Waitlist & seating transfer', 'Merge/split table support'],
    relationships: ['POS & Cashier', 'Self Ordering', 'Order Management'],
    useCase: 'Managing dining room turnover and reservation capacity across casual dining and hospitality venues.',
    iconAsset: '/assets/icons/08-table-management.svg',
    previewExperience: 'pos',
  },
  {
    number: '6.9',
    key: 'delivery.dispatch',
    name: 'Delivery & Dispatch',
    category: 'kitchen_supply',
    summary: 'Delivery zone configuration, fee rules, courier assignment, dispatch board, ETA tracking, and proof of delivery.',
    capabilities: ['Zone & delivery fee rules', 'Driver dispatch & reassignment', 'Proof of delivery capture', 'Failed delivery & return flow'],
    relationships: ['Order Management', 'Customer Experience', 'Enterprise Integration'],
    useCase: 'Orchestrating in-house couriers and scheduled bulk deliveries from cloud kitchens or catering hubs.',
    iconAsset: '/assets/icons/09-delivery-dispatch.svg',
    previewExperience: 'backoffice',
  },
  {
    number: '6.10',
    key: 'menu.management',
    name: 'Menu Management',
    category: 'kitchen_supply',
    summary: 'Versioned F&B product catalog supporting variants, modifier groups, combos, channel pricing, and outlet availability rules.',
    capabilities: ['Categories, variants & modifiers', 'Outlet & channel price rules', 'Time-window availability & sold-out', 'Draft-to-publish versioning'],
    relationships: ['POS & Cashier', 'Recipe & Costing', 'E-Commerce Storefront'],
    useCase: 'Publishing unified brand menus while tailoring regional pricing, combos, and availability per outlet.',
    iconAsset: '/assets/icons/10-menu-management.svg',
    previewExperience: 'backoffice',
  },
  {
    number: '6.11',
    key: 'inventory.management',
    name: 'Inventory Management',
    category: 'kitchen_supply',
    summary: 'Immutable stock movement ledger per outlet and warehouse, daily opname, variance approvals, waste logs, and lot/expiry tracking.',
    capabilities: ['Multi-UOM stock ledger', 'Daily & cycle stock opname', 'Variance approval workflows', 'Inter-outlet transfers & expiry'],
    relationships: ['Procurement', 'Recipe & Costing', 'Warehouse & Central Kitchen'],
    useCase: 'Eliminating blind spots between theoretical recipe consumption and actual physical ingredient counts.',
    iconAsset: '/assets/icons/11-inventory-management.svg',
    previewExperience: 'inventory',
  },
  {
    number: '6.12',
    key: 'procurement.purchasing',
    name: 'Procurement',
    category: 'kitchen_supply',
    summary: 'Supplier master catalog, purchase requests, multi-level approval chains, purchase orders, receiving discrepancy checks, and price history.',
    capabilities: ['Supplier master & price history', 'Purchase request approval chains', 'Goods receiving & discrepancy logs', 'Budget limits & stock reconciliation'],
    relationships: ['Inventory Management', 'Warehouse & Central Kitchen', 'Finance & Accounting'],
    useCase: 'Enforcing segregation of duties from outlet purchase request through central approval to verified goods receipt.',
    iconAsset: '/assets/icons/12-procurement.svg',
    previewExperience: 'inventory',
  },
  {
    number: '6.13',
    key: 'recipe.costing',
    name: 'Recipe & Costing',
    category: 'kitchen_supply',
    summary: 'Operational recipes and sub-recipes with yield conversion, theoretical vs actual food cost (HPP), margin tracking, and stock deduction mapping.',
    capabilities: ['Versioned recipes & sub-recipes', 'Yield & portion unit conversion', 'Theoretical vs actual HPP analysis', 'Controlled intake from KOJI R&D'],
    relationships: ['KOJI R&D Studio', 'Inventory Management', 'Menu Management'],
    useCase: 'Maintaining exact cost-of-goods visibility across every menu item without mixing R&D experiments into active stock.',
    iconAsset: '/assets/icons/13-recipe-costing.svg',
    previewExperience: 'rnd',
  },
  {
    number: '6.14',
    key: 'warehouse.central_kitchen',
    name: 'Warehouse & Central Kitchen',
    category: 'kitchen_supply',
    summary: 'Central storage locations, commissary production planning, batch allocation, finished-goods distribution, and internal receiving.',
    capabilities: ['Central kitchen batch planning', 'Ingredient allocation & variance', 'Multi-location warehouse stock', 'Inter-outlet internal fulfillment'],
    relationships: ['Inventory Management', 'Procurement', 'Recipe & Costing'],
    useCase: 'Producing sauces, doughs, and roasted beans centrally and distributing tracked batches to retail branches.',
    iconAsset: '/assets/icons/14-warehouse-central-kitchen.svg',
    previewExperience: 'inventory',
  },
  {
    number: '6.15',
    key: 'hr.employee',
    name: 'HR & Employee Management',
    category: 'workforce_ops',
    summary: 'Employee master profiles, contracts, department and outlet assignments, onboarding/offboarding, org structure, and portal access lifecycle.',
    capabilities: ['Employee master & contracts', 'Multi-outlet & department mapping', 'Onboarding & offboarding flows', 'Staff self-service profiles'],
    relationships: ['Attendance', 'Workforce Scheduling', 'Payroll & Compensation'],
    useCase: 'Keeping staff identity, outlet assignments, and portal credentials synchronized across growing teams.',
    iconAsset: '/assets/icons/15-hr-employee.svg',
    previewExperience: 'shift_builder',
  },
  {
    number: '6.16',
    key: 'workforce.attendance',
    name: 'Attendance',
    category: 'workforce_ops',
    summary: 'Shift-linked check-in/out with optional notice-backed GPS geofencing, exception correction requests, and manager approval workflows.',
    capabilities: ['Shift-linked clock-in/out', 'Geofence & device validation', 'Late, early & break calculations', 'Exception correction approvals'],
    relationships: ['Workforce Scheduling', 'Payroll & Compensation', 'HR & Employee Management'],
    useCase: 'Capturing verifiable outlet attendance with human-reviewed exception handling prior to payroll cutoff.',
    iconAsset: '/assets/icons/16-attendance.svg',
    previewExperience: 'shift_builder',
  },
  {
    number: '6.17',
    key: 'operations.photo_reports',
    name: 'Outlet Activity & Photo Reports',
    category: 'workforce_ops',
    summary: 'Structured opening/closing inspections, cleanliness checklists, maintenance issue logs, timestamped photo evidence, and corrective actions.',
    capabilities: ['Configurable inspection templates', 'Private storage photo evidence', 'Supervisor review & follow-up', 'Corrective task assignment'],
    relationships: ['Workforce Scheduling', 'Dynamic Form Builder', 'HQ Command Center'],
    useCase: 'Standardizing daily opening, hygiene, and closing verification across geographically distributed outlets.',
    iconAsset: '/assets/icons/17-outlet-activity-photo-reports.svg',
    previewExperience: 'nav_form_builder',
  },
  {
    number: '6.18',
    key: 'workforce.scheduling',
    name: 'Workforce Scheduling & Shift Management',
    category: 'workforce_ops',
    summary: 'Dynamic 1–4+ shift builder, Kanban task cards, operational rules, roster calendars, shift swaps, handover checkpoints, and versioned publication.',
    capabilities: ['Configurable 1–4+ shift presets', 'Drag-and-drop Kanban task cards', 'System-core checkpoint protection', 'Versioned roster & handover logs'],
    relationships: ['Attendance', 'Outlet Photo Reports', 'Payroll & Compensation'],
    useCase: 'Adapting shift workflows cleanly from single-shift booths to 24-hour multi-division hospitality venues.',
    iconAsset: '/assets/icons/18-workforce-scheduling-shift.svg',
    previewExperience: 'shift_builder',
  },
  {
    number: '6.19',
    key: 'payroll.compensation',
    name: 'Payroll & Compensation',
    category: 'workforce_ops',
    summary: 'Salary structures, allowances, attendance-linked overtime, commission components, locked payroll runs, payslip exports, and confidential RBAC.',
    capabilities: ['Structured earning & deduction rules', 'Attendance & overtime linkage', 'Approval & historical run lock', 'Confidential role-gated access'],
    relationships: ['Attendance', 'HR & Employee Management', 'Finance & Accounting'],
    useCase: 'Automating payroll preparation with immutable snapshots and adjustment trails rather than overwriting history.',
    iconAsset: '/assets/icons/19-payroll-compensation.svg',
    previewExperience: 'backoffice',
  },
  {
    number: '6.20',
    key: 'hr.discipline_sp',
    name: 'Employee Discipline & SP',
    category: 'workforce_ops',
    summary: 'Configurable violation categories, SP1–SP3 warning issuance, evidence records, employee acknowledgement/appeal, and restricted HR privacy.',
    capabilities: ['SP1, SP2, SP3 workflow templates', 'Evidence & corrective follow-up', 'Acknowledgement & appeal tracking', 'Restricted HR-only visibility'],
    relationships: ['HR & Employee Management', 'Security & Governance'],
    useCase: 'Documenting fair, auditable workplace compliance records with strict role confidentiality.',
    iconAsset: '/assets/icons/20-employee-discipline-sp.svg',
    previewExperience: 'backoffice',
  },
  {
    number: '6.21',
    key: 'finance.accounting',
    name: 'Finance & Accounting',
    category: 'finance_growth',
    summary: 'Chart of accounts, journal entries, cash/bank reconciliation, petty cash, AP/AR, P&L, balance sheet, cash flow, and period locks.',
    capabilities: ['Chart of accounts & general ledger', 'Outlet cash & bank reconciliation', 'AP, AR & expense controls', 'Multi-outlet consolidated P&L'],
    relationships: ['POS & Cashier', 'Procurement', 'Payroll & Compensation'],
    useCase: 'Tracing every financial summary directly back to auditable POS closings, supplier invoices, and payroll runs.',
    iconAsset: '/assets/icons/21-finance-accounting.svg',
    previewExperience: 'analytics',
  },
  {
    number: '6.22',
    key: 'crm.loyalty',
    name: 'CRM & Loyalty',
    category: 'finance_growth',
    summary: 'Customer 360 profiles, behavioral segments, membership tiers, ledger-backed points, vouchers, gift cards, and loyalty liability reporting.',
    capabilities: ['Customer 360 & spend history', 'Ledger-backed earn/burn points', 'Tiered memberships & vouchers', 'Consent & opt-out governance'],
    relationships: ['Customer Experience', 'Marketing & Campaigns', 'POS & Cashier'],
    useCase: 'Driving repeat visits across all branches with tamper-proof server-side points and voucher redemption.',
    iconAsset: '/assets/icons/22-crm-loyalty.svg',
    previewExperience: 'customer',
  },
  {
    number: '6.23',
    key: 'marketing.campaigns',
    name: 'Marketing & Campaign Management',
    category: 'finance_growth',
    summary: 'Promotion builder, coupon campaigns, customer segmentation, upsell rules, frequency caps, and publication approval workflows.',
    capabilities: ['Targeted promotion & voucher builder', 'Segmented campaign scheduling', 'Upsell & cross-sell rules', 'Approval & performance tracking'],
    relationships: ['CRM & Loyalty', 'Menu Management', 'E-Commerce Storefront'],
    useCase: 'Launching time-bound outlet promotions with clear margin visibility and controlled discount caps.',
    iconAsset: '/assets/icons/23-marketing-campaign.svg',
    previewExperience: 'analytics',
  },
  {
    number: '6.24',
    key: 'portal.owner',
    name: 'Owner Portal',
    category: 'enterprise_rnd',
    summary: 'Executive overview of revenue trends, outlet comparisons, profitability indicators, cash flow, inventory risk, and operational alerts.',
    capabilities: ['Cross-outlet KPI comparison', 'Margin & expense risk alerts', 'Stock & staffing health indicators', 'Permission-scoped drill-downs'],
    relationships: ['Finance & Accounting', 'HQ Command Center', 'Analytics'],
    useCase: 'Giving business owners an accurate, real-time pulse of every outlet without wading through raw spreadsheets.',
    iconAsset: '/assets/icons/24-owner-portal.svg',
    previewExperience: 'analytics',
  },
  {
    number: '6.25',
    key: 'portal.investor',
    name: 'Investor Portal',
    category: 'enterprise_rnd',
    summary: 'Restricted investor identity providing approved financial summaries, performance snapshots, and time-limited document sharing.',
    capabilities: ['Approved performance snapshots', 'Expiring document distribution', 'Download controls & audit logs', 'Isolated from raw PII data'],
    relationships: ['Owner Portal', 'Finance & Accounting', 'Security & Governance'],
    useCase: 'Sharing governed quarterly and monthly outlet reports with stakeholders while protecting customer and staff privacy.',
    iconAsset: '/assets/icons/25-investor-portal.svg',
    previewExperience: 'analytics',
  },
  {
    number: '6.26',
    key: 'hq.command_center',
    name: 'HQ Command Center',
    category: 'enterprise_rnd',
    summary: 'Multi-outlet and multi-brand hierarchy, regional comparisons, central pricing governance, approval queues, and operational compliance.',
    capabilities: ['Brand & regional org hierarchy', 'Central menu & pricing governance', 'Consolidated approval queues', 'Cross-outlet compliance scoring'],
    relationships: ['Owner Portal', 'Franchise Management', 'Menu Management'],
    useCase: 'Enabling corporate operations teams to govern dozens of outlets from one centralized command layer.',
    iconAsset: '/assets/icons/26-hq-command-center.svg',
    previewExperience: 'backoffice',
  },
  {
    number: '6.27',
    key: 'franchise.management',
    name: 'Franchise Management',
    category: 'enterprise_rnd',
    summary: 'Franchisee portals, brand standard SOPs, royalty and fee calculation, outlet audits, agreement tracking, and strict data segregation.',
    capabilities: ['Franchisor/franchisee segregation', 'Royalty & franchise fee engine', 'Brand SOP & compliance audits', 'Contract & renewal tracking'],
    relationships: ['HQ Command Center', 'Finance & Accounting', 'Security & Governance'],
    useCase: 'Scaling a franchised F&B brand with transparent royalty visibility and strict tenant/franchisee boundaries.',
    iconAsset: '/assets/icons/27-franchise-management.svg',
    previewExperience: 'backoffice',
  },
  {
    number: '6.28',
    key: 'support.live_chat',
    name: 'Customer Support & Live Chat',
    category: 'finance_growth',
    summary: 'Tenant customer inbox, agent routing, SLA tracking, ticket escalation, canned replies, and strict separation from internal staff chat.',
    capabilities: ['Tenant-scoped support inbox', 'Department routing & SLA rules', 'Ticket escalation & CSAT', 'Isolated from internal staff channels'],
    relationships: ['Customer Experience', 'Order Management', 'CRM & Loyalty'],
    useCase: 'Resolving guest order inquiries rapidly while linking context safely to verified customer histories.',
    iconAsset: '/assets/icons/28-customer-support-live-chat.svg',
    previewExperience: 'customer',
  },
  {
    number: '6.29',
    key: 'internal.communication',
    name: 'Internal Communication & Collaboration',
    category: 'workforce_ops',
    summary: 'Outlet staff channels, HQ announcements, read acknowledgements, shift handover threads, and operational task mentions.',
    capabilities: ['Outlet & division channels', 'HQ broadcast acknowledgements', 'Task & handover thread linkage', 'Moderation & retention controls'],
    relationships: ['Workforce Scheduling', 'HQ Command Center', 'Outlet Photo Reports'],
    useCase: 'Replacing scattered personal messaging apps with structured, auditable team communication.',
    iconAsset: '/assets/icons/29-internal-communication.svg',
    previewExperience: 'shift_builder',
  },
  {
    number: '6.30',
    key: 'integrations.enterprise',
    name: 'Enterprise Integration',
    category: 'enterprise_rnd',
    summary: 'Tenant-scoped API keys, OAuth clients, signed webhooks with replay protection, import/export pipelines, and connector health monitoring.',
    capabilities: ['Scoped API keys & OAuth clients', 'Signed webhooks & retry queues', 'Integration health telemetry', 'Tenant-isolated credentials'],
    relationships: ['Finance & Accounting', 'Delivery & Dispatch', 'Security & Governance'],
    useCase: 'Connecting KOJI cleanly to enterprise ERPs, payment gateways, and external logistics systems.',
    iconAsset: '/assets/icons/30-enterprise-integration.svg',
    previewExperience: 'platform_control',
  },
  {
    number: '6.31',
    key: 'global.multi_country',
    name: 'Global / Multi-Country Management',
    category: 'enterprise_rnd',
    summary: 'Multi-currency, per-outlet timezones, localization settings, jurisdictional tax configurations, and regional data retention policies.',
    capabilities: ['Multi-currency & locale formatting', 'Outlet-level timezone accuracy', 'Jurisdictional tax structures', 'Regional retention settings'],
    relationships: ['Finance & Accounting', 'HQ Command Center', 'Security & Governance'],
    useCase: 'Preparing regional hospitality groups to expand across borders with localized tax and formatting rules.',
    iconAsset: '/assets/icons/31-global-multi-country.svg',
    previewExperience: 'platform_control',
  },
  {
    number: '6.32',
    key: 'security.governance',
    name: 'Security & Governance',
    category: 'enterprise_rnd',
    summary: 'Multi-tenant isolation, granular RBAC, MFA for privileged roles, session management, immutable audit logs, and controlled support access.',
    capabilities: ['Database & API tenant isolation', 'Granular RBAC & custom roles', 'Privileged MFA & session revocation', 'Time-bound audited support access'],
    relationships: ['Platform Superadmin', 'All 35 Modules'],
    useCase: 'Enforcing backend-authoritative authorization across every user, outlet, and API call.',
    iconAsset: '/assets/icons/32-security-governance.svg',
    previewExperience: 'platform_control',
  },
  {
    number: '6.33',
    key: 'ai.intelligence',
    name: 'KOJI AI Intelligence',
    category: 'enterprise_rnd',
    summary: 'Tenant-scoped forecasting, reorder recommendations, waste anomaly detection, menu margin insights, and operational summaries with human approval gates.',
    capabilities: ['Demand & sales trend insights', 'Reorder & waste anomaly signals', 'Source-traceable recommendations', 'Human-in-the-loop safety guardrails'],
    relationships: ['Analytics', 'Inventory Management', 'Owner Portal'],
    useCase: 'Surfacing actionable operational insights without ever autonomously posting financial journals or payroll changes.',
    iconAsset: '/assets/icons/33-koji-ai-intelligence.svg',
    previewExperience: 'analytics',
  },
  {
    number: '6.34',
    key: 'platform.superadmin',
    name: 'Platform Superadmin',
    category: 'enterprise_rnd',
    summary: 'Global platform command center for tenant lifecycle, canonical feature catalog, entitlement provisioning, quotas, rollouts, and reliability.',
    capabilities: ['Tenant 360 & lifecycle control', 'Feature catalog & dependencies', 'Entitlement & quota provisioning', 'Audit center & platform health'],
    relationships: ['Security & Governance', 'All Tenant Workspaces'],
    useCase: 'Operating a multi-tenant SaaS ecosystem with deterministic entitlement governance and zero tenant code forks.',
    iconAsset: '/assets/icons/34-platform-superadmin.svg',
    previewExperience: 'platform_control',
  },
  {
    number: '6.35',
    key: 'rnd.product_development',
    name: 'KOJI R&D — Product Development Studio',
    category: 'enterprise_rnd',
    summary: 'Dedicated culinary & beverage innovation studio covering concept briefs, formula versioning, trial batches, sensory scorecards, HPP simulation, and controlled production release.',
    capabilities: ['Versioned formula builder & diffs', 'Trial batch & sensory scorecards', 'Timestamped HPP & margin simulator', 'Approval gate to production release'],
    relationships: ['Recipe & Costing', 'Menu Management', 'Inventory Management'],
    useCase: 'Developing new signature drinks and food lines in a trade-secret workspace without affecting live production stock.',
    iconAsset: '/assets/icons/35-koji-rnd-studio.svg',
    previewExperience: 'rnd',
  },
];

export interface IndustrySolutionItem {
  id: string;
  name: string;
  tagline: string;
  description: string;
  image: string;
  imageAlt: string;
  recommendedModules: string[];
  operationalFocus: string[];
}

export const INDUSTRY_SOLUTIONS: IndustrySolutionItem[] = [
  {
    id: 'coffee-shops',
    name: 'Coffee Shops & Specialty Cafes',
    tagline: 'High-speed counter throughput meets craft consistency.',
    description: 'Connect espresso bar workflows, complex drink modifiers, daily bean calibration checklists, and loyalty wallets across single or multi-branch coffee concepts.',
    image: '/assets/photography/industry-coffee-bar.jpg',
    imageAlt: 'Specialty coffee bar espresso extraction',
    recommendedModules: ['POS & Cashier', 'Menu Management', 'Inventory Management', 'Workforce Scheduling', 'CRM & Loyalty', 'KOJI R&D Studio'],
    operationalFocus: ['Modifier-heavy beverage queues', 'Bean, milk & syrup yield tracking', 'Opening calibration & closing opname'],
  },
  {
    id: 'restaurants',
    name: 'Restaurants & Casual Dining',
    tagline: 'Synchronized dining rooms, kitchen stations, and cost control.',
    description: 'Coordinate floor plans, table reservations, multi-station KDS routing, split billing, and theoretical-versus-actual food cost from one operating core.',
    image: '/assets/photography/industry-fine-dining.jpg',
    imageAlt: 'Modern restaurant dining interior',
    recommendedModules: ['POS & Cashier', 'Table Management', 'Kitchen & Production', 'Recipe & Costing', 'Finance & Accounting'],
    operationalFocus: ['Course pacing & expo dispatch', 'Split bills & table transfers', 'Dish-level margin visibility'],
  },
  {
    id: 'bakery-pastry',
    name: 'Bakery & Pastry',
    tagline: 'Batch production precision from dough scaling to morning sell-through.',
    description: 'Manage sub-recipes, batch yields, shelf-life records, morning bake schedules, and waste tracking across retail counters and commissary kitchens.',
    image: '/assets/photography/industry-bakery-pastry.jpg',
    imageAlt: 'Artisan bakery croissants and pastries',
    recommendedModules: ['Warehouse & Central Kitchen', 'Recipe & Costing', 'KOJI R&D Studio', 'Inventory Management', 'POS & Cashier'],
    operationalFocus: ['Sub-recipe batch scaling', 'Lot & expiry management', 'Daily bake-to-waste variance'],
  },
  {
    id: 'cloud-kitchen',
    name: 'Cloud Kitchens',
    tagline: 'Multi-brand virtual menus executing from shared kitchen stations.',
    description: 'Run multiple digital brands out of one physical facility with channel-specific pricing, unified KDS routing, dispatch coordination, and consolidated ingredient pools.',
    image: '/assets/photography/industry-catering-cloud.jpg',
    imageAlt: 'Commercial kitchen food preparation workflow',
    recommendedModules: ['Order Management', 'Kitchen & Production', 'Delivery & Dispatch', 'Menu Management', 'HQ Command Center'],
    operationalFocus: ['Multi-brand order consolidation', 'Prep-time SLA monitoring', 'Shared pantry stock allocation'],
  },
  {
    id: 'catering',
    name: 'Catering & Food Production',
    tagline: 'Scheduled production runs, bulk costing, and verified dispatch.',
    description: 'Plan advance event orders, scale ingredients deterministically, generate procurement requests, and track delivery proof for corporate and event catering.',
    image: '/assets/photography/industry-restaurant-kitchen.jpg',
    imageAlt: 'Culinary team plating food in modern kitchen',
    recommendedModules: ['Order Management', 'Procurement', 'Recipe & Costing', 'Delivery & Dispatch', 'Finance & Accounting'],
    operationalFocus: ['Scheduled order production queues', 'Bulk ingredient procurement', 'Contract invoicing & AR tracking'],
  },
  {
    id: 'central-kitchen',
    name: 'Central Kitchen & Commissary',
    tagline: 'Standardized production hubs supplying every retail outlet.',
    description: 'Allocate raw materials, track production batches, manage internal transfer orders, and verify outlet receiving discrepancies in real time.',
    image: '/assets/photography/rnd-culinary-lab.jpg',
    imageAlt: 'Ingredient weighing and culinary production lab',
    recommendedModules: ['Warehouse & Central Kitchen', 'Inventory Management', 'Procurement', 'Recipe & Costing', 'KOJI R&D Studio'],
    operationalFocus: ['Batch production & yield variance', 'Inter-outlet stock transfers', 'Standardized recipe distribution'],
  },
  {
    id: 'multi-outlet',
    name: 'Multi-Outlet Groups',
    tagline: 'Central governance without slowing down local store managers.',
    description: 'Compare branch performance side by side, enforce menu and pricing standards from HQ, delegate outlet-scoped permissions, and consolidate financial reporting.',
    image: '/assets/photography/enterprise-hospitality-team.jpg',
    imageAlt: 'Multi-outlet hospitality operations leadership review',
    recommendedModules: ['HQ Command Center', 'Owner Portal', 'Outlet Photo Reports', 'Workforce Scheduling', 'Finance & Accounting'],
    operationalFocus: ['Outlet-scoped RBAC & approvals', 'Central menu & promo governance', 'Consolidated P&L and cash flow'],
  },
  {
    id: 'multi-brand',
    name: 'Multi-Brand Organizations',
    tagline: 'Distinct brand identities powered by one shared operating backbone.',
    description: 'Manage separate brands, storefronts, and menus under one corporate tenant while sharing central procurement, finance, HR, and executive reporting.',
    image: '/assets/photography/hero-hospitality-ops.jpg',
    imageAlt: 'Contemporary hospitality counter operations',
    recommendedModules: ['HQ Command Center', 'E-Commerce Storefront', 'Menu Management', 'Finance & Accounting', 'Security & Governance'],
    operationalFocus: ['Brand-isolated customer storefronts', 'Shared commissary & suppliers', 'Cross-brand executive analytics'],
  },
  {
    id: 'franchise-networks',
    name: 'Franchise Networks',
    tagline: 'Brand standard compliance, royalty transparency, and clear boundaries.',
    description: 'Provide franchisees with governed operational workspaces while giving franchisors automated royalty calculations, SOP compliance audits, and network visibility.',
    image: '/assets/photography/enterprise-hospitality-team.jpg',
    imageAlt: 'Franchise governance and compliance review',
    recommendedModules: ['Franchise Management', 'HQ Command Center', 'Outlet Photo Reports', 'Finance & Accounting', 'Security & Governance'],
    operationalFocus: ['Franchisor/franchisee data segregation', 'Royalty & fee automation', 'Outlet compliance audit scoring'],
  },
  {
    id: 'enterprise-hospitality',
    name: 'Enterprise Hospitality',
    tagline: 'Modular governance, custom entitlements, and investor-grade reporting.',
    description: 'Deploy tailored capability combinations across hotels, dining groups, and regional operators with audit trails, custom integrations, and investor portals.',
    image: '/assets/photography/industry-fine-dining.jpg',
    imageAlt: 'Enterprise hospitality venue operations',
    recommendedModules: ['Platform Superadmin', 'Security & Governance', 'Investor Portal', 'Enterprise Integration', 'Global Multi-Country'],
    operationalFocus: ['Custom entitlement matrices', 'API & signed webhook pipelines', 'Privileged MFA & audit compliance'],
  },
];

export const BUSINESS_SCALES = [
  {
    stage: 'MICRO',
    outlets: '1 Outlet · Lean Team',
    headline: 'Start clean with essential daily control',
    description: 'Replace disconnected cash registers and spreadsheets with structured POS checkout, menu management, basic stock tracking, and daily closing reports.',
    coreModules: ['POS & Cashier', 'Menu Management', 'Order Management', 'Daily Stock Opname'],
  },
  {
    stage: 'SMALL',
    outlets: '1–3 Outlets',
    headline: 'Standardize shifts, inventory, and repeat guests',
    description: 'Introduce structured shift checklists, GPS-verified attendance, recipe costing, and member loyalty as your team and order volume expand.',
    coreModules: ['Inventory Management', 'Workforce Scheduling', 'Attendance', 'CRM & Loyalty'],
  },
  {
    stage: 'GROWTH',
    outlets: 'Multi-Outlet Operations',
    headline: 'Centralize procurement, HQ visibility, and payroll',
    description: 'Connect outlet purchase requests, central warehouse distribution, supervisor photo inspections, and consolidated branch performance dashboards.',
    coreModules: ['HQ Command Center', 'Procurement', 'Payroll & Compensation', 'Outlet Photo Reports'],
  },
  {
    stage: 'PROFESSIONAL',
    outlets: 'Multi-Division Groups',
    headline: 'Unify accounting, R&D innovation, and dynamic workflows',
    description: 'Empower dedicated finance, HR, operations, and culinary R&D divisions with versioned formulas, general ledger accounting, and configurable forms.',
    coreModules: ['Finance & Accounting', 'KOJI R&D Studio', 'Dynamic Navigation & Form Builders', 'Analytics & BI'],
  },
  {
    stage: 'ENTERPRISE',
    outlets: 'Multi-Brand, Franchise & Regional',
    headline: 'Govern complex networks with custom entitlements',
    description: 'Operate multi-brand groups and franchise networks with strict tenant boundaries, investor reporting, signed webhooks, and global multi-currency readiness.',
    coreModules: ['Franchise Management', 'Investor Portal', 'Enterprise Integration', 'Security & Governance'],
  },
];

export interface OperationalWorkflowItem {
  id: string;
  title: string;
  subtitle: string;
  steps: { label: string; module: string; detail: string }[];
  safeguard: string;
}

export const OPERATIONAL_WORKFLOWS: OperationalWorkflowItem[] = [
  {
    id: 'menu-pos-kitchen',
    title: 'Menu → POS → Kitchen',
    subtitle: 'Published catalog rules flow straight into checkout and station tickets.',
    steps: [
      { label: 'Publish Versioned Menu', module: '6.10 Menu Management', detail: 'Outlet pricing, modifiers, and availability windows publish as an immutable snapshot.' },
      { label: 'Capture Order at Checkout', module: '6.1 POS & Cashier', detail: 'Idempotent order transaction locks item price, tax, and modifier selections.' },
      { label: 'Route Station Tickets', module: '6.7 Kitchen & Production', detail: 'Bar, hot kitchen, and pastry tickets dispatch automatically with prep timers.' },
      { label: 'Confirm Fulfillment', module: '6.3 Order Management', detail: 'Expo completion updates pickup screens and guest tracking states.' },
    ],
    safeguard: 'Historical order records preserve exact price and tax snapshots even when future menus change.',
  },
  {
    id: 'sales-inventory-finance',
    title: 'Sales → Inventory → Finance',
    subtitle: 'Every closed shift reconciles stock movement and accounting journals.',
    steps: [
      { label: 'Close Cashier Session', module: '6.1 POS & Cashier', detail: 'Payment methods, cash drawer variance, and tax totals lock on closing.' },
      { label: 'Calculate Recipe Usage', module: '6.13 Recipe & Costing', detail: 'Released operational recipes map sold items to theoretical ingredient consumption.' },
      { label: 'Post Ledger Movement', module: '6.11 Inventory Management', detail: 'Immutable stock ledger tracks deductions, waste logs, and opname variances.' },
      { label: 'Reconcile Financials', module: '6.21 Finance & Accounting', detail: 'Revenue, COGS, and cash settlements trace back to verified source documents.' },
    ],
    safeguard: 'Closing records and inventory movements are append-only — never silently overwritten.',
  },
  {
    id: 'procurement-warehouse-production',
    title: 'Procurement → Warehouse → Production',
    subtitle: 'Governed replenishment from supplier request to outlet receiving.',
    steps: [
      { label: 'Raise Purchase Request', module: '6.12 Procurement', detail: 'Low-stock alerts trigger structured requests within budget thresholds.' },
      { label: 'Approve & Receive PO', module: '6.12 Procurement', detail: 'Segregated approvals issue POs; receiving logs capture quantity or price discrepancies.' },
      { label: 'Run Central Batch', module: '6.14 Central Kitchen', detail: 'Commissary allocates raw ingredients into lot-tracked semi-finished batches.' },
      { label: 'Distribute to Outlets', module: '6.11 Inventory Management', detail: 'Inter-outlet transfers update sending warehouse and receiving branch balances.' },
    ],
    safeguard: 'Approval separation of duties prevents the same user from requesting, approving, and receiving unverified stock.',
  },
  {
    id: 'employee-shift-attendance-payroll',
    title: 'Employee → Shift → Attendance → Payroll',
    subtitle: 'Structured workforce execution linked cleanly to compensation.',
    steps: [
      { label: 'Assign Staff & Role', module: '6.15 HR & Employee', detail: 'Employee profiles define outlet scope, division, and compensation structure.' },
      { label: 'Publish Shift Roster', module: '6.18 Shift Management', detail: 'Dynamic 1–4+ shift schedules attach mandatory checklists and handover checkpoints.' },
      { label: 'Verify Clock-In & Exceptions', module: '6.16 Attendance', detail: 'Geofenced check-ins calculate lateness and overtime with human exception review.' },
      { label: 'Approve Locked Payroll Run', module: '6.19 Payroll', detail: 'Verified hours feed calculation snapshots and confidential payslip generation.' },
    ],
    safeguard: 'Payroll modifications after approval require explicit adjustment or reversal records — never silent edits.',
  },
  {
    id: 'rnd-to-production',
    title: 'Product Research → Approved Production',
    subtitle: 'Isolate innovation from live operations until formal release.',
    steps: [
      { label: 'Author Concept & Formula', module: '6.35 KOJI R&D Studio', detail: 'Create versioned ingredient compositions and compare supplier alternatives.' },
      { label: 'Execute Trial & Sensory Score', module: '6.35 KOJI R&D Studio', detail: 'Log planned vs actual batch yields, taste/aroma/texture rubrics, and shelf-life tests.' },
      { label: 'Simulate HPP & Approve', module: '6.35 KOJI R&D Studio', detail: 'Review timestamped ingredient costs, allergen provenance, and QA sign-off.' },
      { label: 'Release Immutable Snapshot', module: '6.13 Recipe & Costing', detail: 'Authorized release publishes active production recipe to selected brands/outlets.' },
    ],
    safeguard: 'Experimental formulas never deduct live production inventory automatically.',
  },
  {
    id: 'customer-ordering-loyalty',
    title: 'Customer Ordering → Loyalty & CRM',
    subtitle: 'Turn every direct order into lasting guest intelligence.',
    steps: [
      { label: 'Browse Tenant Storefront', module: '6.5 Tenant Storefront', detail: 'Guests view outlet-accurate menu items, allergens, and active campaigns.' },
      { label: 'Place & Track Order', module: '6.4 Customer Experience', detail: 'Authenticated orders stream live kitchen and delivery milestones.' },
      { label: 'Accrue Ledger Points', module: '6.22 CRM & Loyalty', detail: 'Server-side loyalty ledger awards points and unlocks tier vouchers safely.' },
      { label: 'Engage & Support', module: '6.28 Customer Support', detail: 'Segmented campaigns and consent-backed live chat strengthen guest retention.' },
    ],
    safeguard: 'Loyalty balances and voucher eligibility are computed strictly server-side, never trusted from client state.',
  },
];

export type IntegrationStatus = 'Available' | 'In Development' | 'Planned' | 'Custom Integration';

export interface IntegrationItem {
  id: string;
  name: string;
  category: 'Payments & Billing' | 'Delivery & Channels' | 'Accounting & ERP' | 'Messaging & Identity' | 'Hardware & Devices' | 'Developer Platform';
  status: IntegrationStatus;
  description: string;
  notes: string;
}

export const INTEGRATION_ECOSYSTEM: IntegrationItem[] = [
  {
    id: 'thermal-receipt-print',
    name: 'Browser & Thermal Receipt Printing',
    category: 'Hardware & Devices',
    status: 'Available',
    description: 'Structured receipt, kitchen ticket, and stocklist print layouts built directly into POS and Back Office workflows.',
    notes: 'Verified in current platform print workflows.',
  },
  {
    id: 'qr-ordering-scanner',
    name: 'QR Code Generation & Table Scanning',
    category: 'Hardware & Devices',
    status: 'Available',
    description: 'Native QR code generation for tables, self-ordering entry points, and operational verification.',
    notes: 'Built-in capability with zero external middleware required.',
  },
  {
    id: 'firebase-identity',
    name: 'Identity & OAuth Authentication Provider',
    category: 'Messaging & Identity',
    status: 'Available',
    description: 'Server-verified identity tokens paired with KOJI tenant membership and RBAC authorization.',
    notes: 'Active in authentication architecture; identity is separated from tenant permissions.',
  },
  {
    id: 'realtime-sse-hub',
    name: 'Tenant-Scoped Real-Time Event Stream',
    category: 'Developer Platform',
    status: 'Available',
    description: 'Server-Sent Events (SSE) partitioned by tenant and branch context for live order and operational updates.',
    notes: 'Verified in platform backend hub.',
  },
  {
    id: 'postgres-rls',
    name: 'PostgreSQL Multi-Tenant Storage Layer',
    category: 'Developer Platform',
    status: 'In Development',
    description: 'Relational persistence with row-level tenant isolation policies and migration scripts.',
    notes: 'Foundation schema implemented; domain migration in progress.',
  },
  {
    id: 'payment-gateways',
    name: 'Regional Payment Gateway & QRIS APIs',
    category: 'Payments & Billing',
    status: 'In Development',
    description: 'Direct settlement reconciliation and automated payment confirmation callbacks per tenant credential.',
    notes: 'Requires verified tenant merchant credentials and provider certification.',
  },
  {
    id: 'accounting-sync',
    name: 'External Accounting Software Connectors',
    category: 'Accounting & ERP',
    status: 'Planned',
    description: 'Scheduled journal, tax summary, and supplier invoice exports for external bookkeeping systems.',
    notes: 'Structured CSV/ledger export supported; direct bi-directional connectors planned.',
  },
  {
    id: 'delivery-marketplaces',
    name: 'Food Delivery Marketplace Intake',
    category: 'Delivery & Channels',
    status: 'Planned',
    description: 'Unified menu sync and order intake from third-party delivery aggregators into KOJI Order Management.',
    notes: 'Roadmap capability subject to partner API agreements.',
  },
  {
    id: 'whatsapp-business',
    name: 'Official Business Messaging Providers',
    category: 'Messaging & Identity',
    status: 'Planned',
    description: 'Consent-backed operational alerts and customer order notifications through official messaging APIs.',
    notes: 'Never enabled without verified tenant credentials and provider approval.',
  },
  {
    id: 'signed-webhooks-api',
    name: 'Enterprise REST API & Signed Webhooks',
    category: 'Developer Platform',
    status: 'Custom Integration',
    description: 'Dedicated tenant-scoped API clients, replay-protected webhook signatures, and ERP integration engineering.',
    notes: 'Scoped per enterprise architecture review.',
  },
  {
    id: 'enterprise-sso',
    name: 'Enterprise SSO (SAML / OIDC)',
    category: 'Messaging & Identity',
    status: 'Custom Integration',
    description: 'Corporate directory federation for multi-brand and hospitality enterprise organizations.',
    notes: 'Available via custom enterprise deployment scope.',
  },
  {
    id: 'bi-warehouse-export',
    name: 'Data Warehouse & BI Pipeline Export',
    category: 'Accounting & ERP',
    status: 'Custom Integration',
    description: 'Governed analytical snapshots and scheduled exports for corporate business intelligence teams.',
    notes: 'Configured per tenant retention and governance policy.',
  },
];

export interface PackageTrackItem {
  id: 'STARTER' | 'GROWTH' | 'SCALE' | 'ENTERPRISE';
  name: string;
  tagline: string;
  idealFor: string;
  outletGuidance: string;
  highlighted?: boolean;
  includedCapabilities: string[];
  optionalAddOns: string[];
}

export const PACKAGING_TRACKS: PackageTrackItem[] = [
  {
    id: 'STARTER',
    name: 'Starter',
    tagline: 'Essential operations for single-outlet businesses.',
    idealFor: 'Independent coffee shops, cafes, bakeries, and single-venue kitchens.',
    outletGuidance: 'Designed for 1 outlet · Accessible entry configuration',
    includedCapabilities: [
      'POS & Cashier with session closing',
      'Order Management (Dine-in & Takeaway)',
      'Menu Management with variants & modifiers',
      'Basic Inventory & daily stock opname',
      'Core operational sales & shift summaries',
      'Standard staff roles & outlet permissions',
    ],
    optionalAddOns: ['Self Ordering (QR)', 'Tenant Storefront', 'CRM & Loyalty'],
  },
  {
    id: 'GROWTH',
    name: 'Growth',
    tagline: 'Multi-outlet operations and centralized management.',
    idealFor: 'Expanding restaurant groups, multi-branch cafes, and cloud kitchens.',
    outletGuidance: 'Configured per outlet count · Multi-branch ready',
    highlighted: true,
    includedCapabilities: [
      'Everything in Starter configuration',
      'HQ Command Center & outlet comparisons',
      'Kitchen Display System (KDS) & station routing',
      'Full Inventory, Procurement & Recipe Costing',
      'Dynamic 1–4+ Shift Builder & GPS Attendance',
      'CRM, Member Loyalty & Tenant Storefront',
    ],
    optionalAddOns: ['Outlet Photo Reports', 'Central Kitchen', 'KOJI R&D Studio'],
  },
  {
    id: 'SCALE',
    name: 'Scale',
    tagline: 'Advanced operations, workforce, finance, and business intelligence.',
    idealFor: 'Multi-division F&B operators with HR, finance, commissary, and QA teams.',
    outletGuidance: 'Multi-outlet & central kitchen · Division-level RBAC',
    includedCapabilities: [
      'Everything in Growth configuration',
      'Warehouse & Central Kitchen production batches',
      'Payroll, Compensation & HR Discipline (SP)',
      'Finance, General Ledger & Multi-Outlet P&L',
      'Dynamic Navigation & Custom Form Builders',
      'Outlet Photo Reports & Customer Live Chat',
    ],
    optionalAddOns: ['KOJI R&D Studio', 'KOJI AI Intelligence', 'Digital Screens'],
  },
  {
    id: 'ENTERPRISE',
    name: 'Enterprise',
    tagline: 'Multi-brand, franchise, custom entitlements, and governance.',
    idealFor: 'Franchise networks, hospitality groups, and regional multi-brand enterprises.',
    outletGuidance: 'Custom outlet & brand topology · Tailored governance',
    includedCapabilities: [
      'Everything in Scale configuration',
      'Multi-Brand Hierarchy & Franchise Management',
      'Dedicated KOJI R&D Studio & Investor Portal',
      'Custom Feature Entitlements & Quotas',
      'Enterprise Integrations, APIs & Signed Webhooks',
      'Privileged MFA, Audit Center & Controlled Support',
    ],
    optionalAddOns: ['Global Multi-Country', 'Enterprise SSO', 'Custom ERP Pipelines'],
  },
];

export const OPTIONAL_ADDONS = [
  {
    key: 'rnd.product_development',
    name: 'KOJI R&D — Product Development Studio',
    summary: 'Formula versioning, trial batches, sensory scorecards, HPP simulation, and controlled production release.',
  },
  {
    key: 'ai.intelligence',
    name: 'KOJI AI Intelligence',
    summary: 'Tenant-scoped demand insights, reorder signals, waste anomaly detection, and executive summaries.',
  },
  {
    key: 'warehouse.central_kitchen',
    name: 'Central Kitchen & Warehouse',
    summary: 'Commissary batch production, raw material allocation, lot/expiry tracking, and branch transfers.',
  },
  {
    key: 'franchise.management',
    name: 'Franchise Management',
    summary: 'Franchisee isolation, royalty calculations, SOP compliance scoring, and agreement governance.',
  },
  {
    key: 'digital.screens',
    name: 'Digital Menu Boards & Queue Screens',
    summary: 'Outlet-registered menu displays, promotional playlists, and order-ready pickup boards.',
  },
  {
    key: 'integrations.enterprise',
    name: 'Enterprise API, Webhooks & Custom Connectors',
    summary: 'Scoped API access, signed webhooks, and custom accounting/ERP integration workflows.',
  },
];

export const FAQ_ITEMS: { q: string; a: string }[] = [
  {
    q: 'What is KOJI?',
    a: 'KOJI is an integrated F&B and Hospitality Operating System developed by RAW DIGITAL TECH. Rather than functioning solely as a cash register, KOJI connects POS, order management, kitchen display, menu governance, inventory, procurement, central kitchen, workforce scheduling, payroll, finance, CRM, and culinary R&D inside one modular multi-tenant platform.',
  },
  {
    q: 'Who is KOJI designed for?',
    a: 'KOJI is engineered for the full spectrum of food and hospitality operators: independent coffee shops, cafes, restaurants, bakeries, cloud kitchens, catering businesses, central kitchens, multi-outlet groups, multi-brand organizations, franchise networks, and enterprise hospitality groups.',
  },
  {
    q: 'Can small businesses use KOJI without buying an enterprise suite?',
    a: 'Yes. KOJI follows the principle: start with what your business needs and expand as your business grows. Single-outlet operators can begin with the Starter configuration covering essential POS, menu, order, and daily stock operations, then activate additional modules whenever needed.',
  },
  {
    q: 'Can KOJI manage multiple outlets and multiple brands?',
    a: 'Yes. KOJI models a flexible organization hierarchy supporting Tenants, Brands, optional Regions, Outlets, and Central Warehouses. Simple single-outlet tenants operate without extra complexity, while multi-brand groups govern shared procurement and consolidated financials from HQ.',
  },
  {
    q: 'Can modules be configured individually?',
    a: 'Yes. KOJI organizes its ecosystem into 35 canonical module groups governed by a deterministic Feature Entitlement Engine. Businesses can combine baseline packages with optional capabilities such as KOJI R&D Studio, Central Kitchen, or Franchise Management based on operational needs.',
  },
  {
    q: 'How does feature entitlement work?',
    a: 'Every capability is evaluated server-side using the rule: Entitlement Before Permission. Platform administrators provision which modules and quotas belong to a tenant, and Tenant Owners then delegate granular role and outlet permissions strictly within those active entitlements.',
  },
  {
    q: 'What is KOJI R&D — Product Development Studio?',
    a: 'KOJI R&D is a dedicated workspace inside the tenant Back Office for developing new beverages and food products from concept brief through formula versioning, trial batches, sensory evaluations, HPP and margin simulation, shelf-life validation, and formal approval before controlled release to active production.',
  },
  {
    q: 'How does KOJI protect proprietary recipes and formulas?',
    a: 'R&D records are strictly tenant-isolated and locked by project, division, and role permissions. Experimental formulas never mutate live inventory automatically, completed trials and versions are immutable, and production teams only access formally approved release snapshots.',
  },
  {
    q: 'Does KOJI support different user roles and outlet restrictions?',
    a: 'Yes. KOJI enforces backend-authoritative Role-Based Access Control (RBAC) paired with explicit outlet, brand, and department scopes. Owners, HQ managers, outlet supervisors, cashiers, baristas, kitchen staff, HR, finance, R&D teams, and investors each see only authorized data and actions.',
  },
  {
    q: 'What devices are supported?',
    a: 'KOJI adapts interfaces by operational context: desktop workspaces for executive administration, finance, analytics, and R&D; touch-optimized tablet interfaces for POS terminals, KDS stations, and floor management; and mobile-first flows for staff attendance, checklists, photo reports, approvals, and guest ordering.',
  },
  {
    q: 'How does pricing work?',
    a: 'KOJI pricing is structured modularly around your selected capabilities, optional add-ons, and number of outlets. Because commercial pricing tiers are tailored to your operational scope, use the Interactive Scope Estimator on this page to build your configuration summary and request an official proposal.',
  },
  {
    q: 'Can KOJI support franchise operations?',
    a: 'Yes. The Franchise Management module enforces strict data segregation between franchisor and franchisee workspaces while supporting brand standard SOPs, compliance audits, royalty calculations, and multi-outlet reporting.',
  },
  {
    q: 'How can our business request a demo or tailored proposal?',
    a: 'You can either complete the Interactive Scope Estimator to pre-fill your recommended modules or go directly to the Request a Demo form below. Your submission is recorded directly by our platform backend so the RAW DIGITAL TECH team can prepare a tailored walkthrough.',
  },
];

export type LegalDocKey = 'terms' | 'privacy' | 'cookies' | 'dpa' | 'aup';

export const LEGAL_DOCUMENTS: Record<
  LegalDocKey,
  { title: string; status: string; updated: string; sections: { heading: string; body: string }[] }
> = {
  terms: {
    title: 'Terms of Service',
    status: 'Draft Framework — Pending Final Legal Counsel Approval',
    updated: 'December 2026',
    sections: [
      {
        heading: '1. Platform Scope & Commercial Agreements',
        body: 'KOJI is a multi-tenant software platform operated by RAW DIGITAL TECH (Indonesia). Access to production tenant environments, commercial pricing, module entitlements, and service levels is governed exclusively by a countersigned master subscription agreement or order form.',
      },
      {
        heading: '2. Tenant Responsibilities & Authorized Use',
        body: 'Each Tenant Owner is responsible for managing internal staff accounts, role permissions, outlet scopes, and compliance with applicable food safety, employment, payroll, and tax laws in their operating jurisdiction.',
      },
      {
        heading: '3. Data Ownership & Historical Integrity',
        body: 'Tenants retain ownership of their business, customer, operational, and R&D records. Changes to subscription entitlements follow documented transition policies (read-only export or archive) rather than silent deletion.',
      },
      {
        heading: '4. Non-Binding Website Information',
        body: 'Information, illustrative interface previews, and scope estimates presented on usekoji.rawdigital.tech are for product evaluation purposes and do not constitute a binding commercial quotation or legal warranty.',
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    status: 'Draft Framework — Pending Final Legal Counsel Approval',
    updated: 'December 2026',
    sections: [
      {
        heading: '1. Information Collected on This Website',
        body: 'When you submit a Request a Demo or Contact Sales form, we collect only the business contact and operational scope details you explicitly enter (name, work email, organization, industry, outlet count, selected modules, and consultation preferences).',
      },
      {
        heading: '2. Purpose of Processing',
        body: 'Submitted inquiry records are used solely to respond to your consultation request, prepare a tailored KOJI demonstration, and communicate regarding your evaluation.',
      },
      {
        heading: '3. Preference Storage & Cookies',
        body: 'This website stores essential preferences locally (such as Light/Dark theme selection and cookie consent choices). Optional analytics or functional preference categories remain disabled unless you explicitly enable them in Cookie Preferences.',
      },
      {
        heading: '4. Security & Tenant Separation',
        body: 'Marketing inquiry records are maintained separately from tenant operational databases. Platform security controls enforce strict multi-tenant boundaries and audit logging.',
      },
    ],
  },
  cookies: {
    title: 'Cookie Policy',
    status: 'Draft Framework — Pending Final Legal Counsel Approval',
    updated: 'December 2026',
    sections: [
      {
        heading: '1. Strictly Necessary Storage',
        body: 'Essential browser storage is used to remember your theme preference (Light/Dark mode), cookie consent settings, and security session state when signing into an authorized workspace.',
      },
      {
        heading: '2. Functional & Experience Preferences',
        body: 'Optional functional storage remembers your interactive scope estimator selections and product preview tab state during evaluation.',
      },
      {
        heading: '3. Analytics & Performance Cookies',
        body: 'Optional analytics remain disabled by default until you grant explicit consent via the Cookie Preferences control in the footer.',
      },
    ],
  },
  dpa: {
    title: 'Data Processing Agreement (Overview)',
    status: 'Draft Framework — Pending Final Legal Counsel Approval',
    updated: 'December 2026',
    sections: [
      {
        heading: '1. Roles of the Parties',
        body: 'For tenant operational data processed within KOJI, the subscribing business acts as Data Controller and RAW DIGITAL TECH acts as Data Processor operating strictly under documented tenant instructions.',
      },
      {
        heading: '2. Technical & Organizational Safeguards',
        body: 'Core platform architecture enforces logical tenant isolation, backend-authoritative authorization, encrypted transport, privileged access controls, and audited time-bound support sessions.',
      },
      {
        heading: '3. Sub-Processors & Export Rights',
        body: 'Formal sub-processor disclosures, retention schedules, and tenant data export/deletion procedures are executed as part of enterprise onboarding agreements.',
      },
    ],
  },
  aup: {
    title: 'Acceptable Use Policy',
    status: 'Draft Framework — Pending Final Legal Counsel Approval',
    updated: 'December 2026',
    sections: [
      {
        heading: '1. Prohibited Conduct',
        body: 'Users may not attempt to bypass tenant isolation, probe unauthorized API endpoints, submit automated spam through public forms, upload malicious payloads, or misrepresent identity credentials.',
      },
      {
        heading: '2. Operational Integrity',
        body: 'Dynamic navigation builders, custom forms, and API integrations must operate strictly within registered platform capabilities and documented rate limits.',
      },
    ],
  },
};
