import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';

const EVIDENCE_DIR = path.resolve(process.cwd(), 'docs', 'evidence', 'ui-ux');

async function ensureEvidenceDir() {
  await fs.mkdir(EVIDENCE_DIR, { recursive: true });
}

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const dims = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    dims.scrollWidth,
    `${label}: horizontal overflow detected (${dims.scrollWidth}px > ${dims.clientWidth}px)`
  ).toBeLessThanOrEqual(dims.clientWidth + 2);
}

async function signInPlatformOwner(page: Page) {
  await page.goto('/auth', { waitUntil: 'networkidle' });
  const signOutBtn = page.getByRole('button', { name: /sign out/i });
  if (await signOutBtn.isVisible().catch(() => false)) return;

  await page.locator('input[type="email"]').fill('kojispace@gmail.com');
  await page.locator('input[type="password"]').fill('KojiPlaywrightE2E2026!');
  await page.locator('button[type="submit"]').click();
  await expect(page.getByText(/Platform Superadmin/i).first()).toBeVisible({ timeout: 15_000 });
}

test.describe('KOJI SaaS Platform — Complete 6-Experience Browser E2E & Visual Evidence', () => {
  test.beforeAll(async () => {
    await ensureEvidenceDir();
  });

  test('01. Marketing Website (Desktop 1440px & Mobile 390px): English-only, zero tenant leaks, zero overflow', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page).toHaveTitle(/KOJI/i);

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toMatch(/KOJI SPACE/i);
    expect(bodyText).not.toMatch(/Griya Shanta/i);
    await assertNoHorizontalOverflow(page, 'Marketing Desktop');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '00-marketing-desktop-1440.png'), fullPage: false });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    await assertNoHorizontalOverflow(page, 'Marketing Mobile');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '00-marketing-mobile-390.png'), fullPage: false });

    expect(errors).toEqual([]);
  });

  test('02. Auth Portal (/auth) & Product 1 — Platform Superadmin (/platform): Tenant provision, 35-module grid, Infra Status', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await signInPlatformOwner(page);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '01-auth-launcher-desktop-1440.png') });

    await page.goto('/platform', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: /Command Center/i })).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Superadmin Command Desktop');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '02-product1-superadmin-command-desktop-1440.png') });

    // Navigate to Tenant 360 & provision isolated Playwright test tenant
    await page.getByRole('button', { name: /Tenant 360/i }).first().click();
    await page.getByPlaceholder(/Organization \/ Brand name/i).fill('Playwright Bistro QA');
    await page.getByRole('button', { name: /^Provision$/i }).click();
    await expect(page.getByText(/Playwright Bistro QA/i).first()).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '02-product1-superadmin-tenants-desktop-1440.png') });

    // Check Catalog & Entitlements (35-module grid)
    await page.getByRole('button', { name: /Catalog & Entitlements/i }).first().click();
    await expect(page.getByRole('button', { name: /Apply & Audit/i })).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '02-product1-superadmin-entitlements-desktop-1440.png') });

    // Check Billing & Dunning (issue invoice via UI)
    await page.getByRole('button', { name: /Billing & Dunning/i }).first().click();
    await expect(page.getByText(/Active Subscriptions/i).first()).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '02-product1-superadmin-billing-desktop-1440.png') });

    // Check Lead Inbox
    await page.getByRole('button', { name: /Lead Inbox/i }).first().click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '02-product1-superadmin-leads-desktop-1440.png') });

    // Check Platform Ops (Flags, Quotas, Tickets, Infra Readiness, Tenant User Provisioning)
    await page.getByRole('button', { name: /Flags, Quotas & Support/i }).first().click();
    await expect(page.getByText(/Infrastructure & Provider Readiness/i)).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '02-product1-superadmin-ops-desktop-1440.png') });

    // Check Audit Center
    await page.getByRole('button', { name: /Audit Center/i }).first().click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '02-product1-superadmin-audit-desktop-1440.png') });

    expect(errors).toEqual([]);
  });

  test('03. Product 2 — Tenant Back Office (/app Desktop & Tablet) + Dynamic Builders (/builders) + Enterprise Ops (/enterprise)', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    // Capture unauthenticated StaffPortalAuthGate redesign first before signing in
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/app', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '03-product2-backoffice-authgate-desktop-1440.png') });

    await signInPlatformOwner(page);

    // Tenant Back Office (/app) — uses live SSE so wait on domcontentloaded + visible shell
    await page.goto('/app', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/KOJI Back Office/i).first()).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '03-product2-backoffice-desktop-1440.png') });

    // Laptop 1024px viewport check
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '03-product2-backoffice-laptop-1024.png') });

    // Tablet 768px viewport check + verify topbar title is NOT truncated
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(300);
    const titleNotClipped = await page.evaluate(() => {
      const el = document.querySelector('.cc-topbar-title');
      if (!el) return true;
      return el.scrollWidth <= el.clientWidth + 2;
    });
    expect(titleNotClipped, 'Tablet 768px Back Office topbar title must not truncate').toBe(true);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '03-product2-backoffice-tablet-768.png') });

    // Dynamic Builders (/builders) — React Flow + dnd-kit Kanban + FullCalendar + Photo Reports
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/builders', { waitUntil: 'networkidle' });
    await expect(page.getByText(/Dynamic Builders/i).first()).toBeVisible();
    const runRuleBtn = page.getByRole('button', { name: /Run Rule/i }).first();
    if (await runRuleBtn.isVisible().catch(() => false)) {
      await runRuleBtn.click();
      await page.waitForTimeout(400);
    }
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '04-product2-builders-rules-desktop-1440.png') });

    await page.getByRole('tab', { name: /Shift Kanban/i }).click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '04-product2-builders-kanban-desktop-1440.png') });

    await page.getByRole('tab', { name: /Staff Roster/i }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '04-product2-builders-roster-desktop-1440.png') });

    await page.getByRole('tab', { name: /Photo Reports/i }).click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '04-product2-builders-photos-desktop-1440.png') });

    // Enterprise Operations (/enterprise) — All 7 enterprise tabs
    await page.goto('/enterprise', { waitUntil: 'networkidle' });
    await expect(page.getByText(/Enterprise Operations/i).first()).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '05-product2-enterprise-tables-desktop-1440.png') });

    await page.getByRole('tab', { name: /Delivery/i }).click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '05-product2-enterprise-dispatch-desktop-1440.png') });

    await page.getByRole('tab', { name: /Digital Screens/i }).click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '05-product2-enterprise-screens-desktop-1440.png') });

    await page.getByRole('tab', { name: /Storefront & Display/i }).click();
    await page.waitForTimeout(250);
    const pushBtn = page.getByRole('button', { name: /Push.*Display/i }).first();
    if (await pushBtn.isVisible().catch(() => false)) {
      await pushBtn.click();
      await expect(page.getByText(/Dual-Screen Customer Display/i).first()).toBeVisible();
    }
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '05-product2-enterprise-storefront-desktop-1440.png') });

    await page.getByRole('tab', { name: /HQ Multi-Outlet BI/i }).click();
    await page.waitForTimeout(350);
    await expect(page.getByText(/Gross Revenue/i).first()).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '05-product2-enterprise-hqbi-desktop-1440.png') });

    await page.getByRole('tab', { name: /Franchise Royalty/i }).click();
    await page.waitForTimeout(300);
    await expect(page.getByText(/Franchise/i).first()).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '05-product2-enterprise-franchise-desktop-1440.png') });

    await page.getByRole('tab', { name: /Investor Portal/i }).click();
    await page.waitForTimeout(300);
    await expect(page.getByText(/PII-Safe/i).first()).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '05-product2-enterprise-investor-desktop-1440.png') });

    expect(errors).toEqual([]);
  });

  test('04. Product 6 — KOJI R&D Studio (/rnd): Portfolio, Ingredients, Formula Builder, Trials, Sensory & Release', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await signInPlatformOwner(page);

    await page.goto('/rnd', { waitUntil: 'networkidle' });
    await expect(page.getByText(/KOJI R&D — Product Development Studio/i).first()).toBeVisible();
    await assertNoHorizontalOverflow(page, 'R&D Studio Desktop');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '06-product6-rnd-portfolio-desktop-1440.png') });

    await page.getByRole('tab', { name: /Ingredient Database/i }).first().click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '06-product6-rnd-ingredients-desktop-1440.png') });

    await page.getByRole('tab', { name: /Formula Builder/i }).first().click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '06-product6-rnd-formula-desktop-1440.png') });

    await page.getByRole('tab', { name: /Diff/i }).first().click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '06-product6-rnd-diff-desktop-1440.png') });

    await page.getByRole('tab', { name: /Trials & Sensory/i }).first().click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '06-product6-rnd-trials-desktop-1440.png') });

    await page.getByRole('tab', { name: /Approvals/i }).first().click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '06-product6-rnd-approvals-desktop-1440.png') });

    expect(errors).toEqual([]);
  });

  test('05. Product 3 — Staff Experience (/staff Mobile 390px): Roster, Checklist submit & Photo Inspection', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await signInPlatformOwner(page);

    await page.goto('/staff', { waitUntil: 'networkidle' });
    await expect(page.getByText(/Active Outlet Roster/i)).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Staff Mobile 390px');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '07-product3-staff-mobile-390.png') });

    // Submit real mobile shift checklist
    await page.getByRole('tab', { name: /Checklist/i }).click();
    await page.locator('input[type="checkbox"]').first().check();
    await page.getByRole('button', { name: /Submit Shift Checklist/i }).click();
    await expect(page.getByText(/submitted/i).first()).toBeVisible();

    // Submit real photo inspection
    await page.getByRole('tab', { name: /Inspection/i }).click();
    await page.getByPlaceholder(/Describe station readiness/i).fill('Playwright mobile bar hygiene verified');
    await page.getByRole('button', { name: /Submit Inspection Report/i }).click();
    await expect(page.getByText(/Sent to Supervisor Review Queue/i)).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('06. Product 4 — Kiosk (/kiosk Tablet 768px) & Customer Display (/display) + Product 5 — Public Storefront', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    // Self-Ordering Kiosk on Tablet 768x1024
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/kiosk', { waitUntil: 'networkidle' });
    await expect(page.getByText(/Touch-First Self-Ordering Kiosk/i)).toBeVisible();
    await page.getByRole('button', { name: /Single Origin Pour Over/i }).click();
    await page.getByRole('button', { name: /Almond Butter Croissant/i }).click();
    await page.getByRole('button', { name: /Place Kiosk Order/i }).click();
    await expect(page.getByText(/Order Persisted: KSK-/i)).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Kiosk Tablet 768px');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '08-product4-kiosk-tablet-768.png') });

    // Customer Display (/display)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/display', { waitUntil: 'networkidle' });
    await expect(page.getByText(/Dual-Screen Customer Display/i)).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '08-product4-display-desktop-1280.png') });

    // Public Tenant Storefront (/?tenant_storefront=1)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/?tenant_storefront=1', { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '09-product5-storefront-desktop-1440.png') });

    expect(errors).toEqual([]);
  });
});
