import { expect, test } from '@playwright/test';

test.describe('KOJI Public Commerce & Multi-Tenant Storefront E2E', () => {
  test('Public Store Discovery (/discover) renders cleanly on desktop & mobile with zero overflow', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/discover', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: /Discover independent F&B stores/i })).toBeVisible();
    const d1 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    expect(d1.sw).toBeLessThanOrEqual(d1.cw + 2);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    const d2 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    expect(d2.sw).toBeLessThanOrEqual(d2.cw + 2);
    expect(errors).toEqual([]);
  });

  test('Unpublished or unknown tenant slug (/s/does-not-exist) fails safely without falling back to KOJI SPACE', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/s/does-not-exist-qa', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: /Storefront Unavailable/i })).toBeVisible();
    const text = await page.locator('body').innerText();
    expect(text).not.toMatch(/Griya Shanta/i);
  });

  test('End-to-End Guest Commerce Journey: Provision Tenant -> Storefront Builder Publish -> Discovery -> Cart -> Voucher -> Checkout -> Sandbox Pay -> Track -> Chat', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    // 1. Sign in as platform owner
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/auth', { waitUntil: 'networkidle' });
    await page.locator('input[type="email"]').fill('kojispace@gmail.com');
    await page.locator('input[type="password"]').fill('KojiPlaywrightE2E2026!');
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText(/Platform Superadmin/i).first()).toBeVisible({ timeout: 15_000 });

    // 2. Provision isolated commerce QA tenant & publish via API using authenticated session
    const setupRes = await page.evaluate(async () => {
      const h = { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
      const tRes = await fetch('/api/platform/tenants', {
        method: 'POST', headers: h,
        body: JSON.stringify({ slug: 'artisan-qa-bake', name: 'Artisan QA Bakehouse', plan: 'professional' }),
      });
      const tBody = await tRes.json();
      const tid = tBody?.tenant?.id || 'tenant-artisan-qa-bake';

      // Seed real catalog in tenant site-config (Single Source of Truth)
      await fetch(`/api/site-config?tenantId=${encodeURIComponent(tid)}`, {
        method: 'PUT', headers: { ...h, 'X-Koji-Tenant-Id': tid },
        body: JSON.stringify({
          config: {
            catalog: {
              products: [
                { id: 'qa-sourdough', name: 'Country Sourdough Loaf', category: 'Bread', description: 'Naturally leavened 24h fermentation', price: 45000, available: true, stock: 12 },
                { id: 'qa-latte', name: 'Sea Salt Caramel Latte', category: 'Coffee', description: 'House-made caramel espresso', price: 32000, available: true, stock: 20 },
              ],
            },
          },
        }),
      });

      // Add voucher & publish 24h-open storefront
      await fetch('/api/storefront-builder/vouchers', {
        method: 'POST', headers: { ...h, 'X-Koji-Tenant-Id': tid },
        body: JSON.stringify({ tenantId: tid, code: 'WELCOME10', title: '10% Off First Order', discountType: 'percent', discountValue: 10, minOrderIdr: 30000 }),
      });
      const allDays = Object.fromEntries(['mon','tue','wed','thu','fri','sat','sun'].map((d) => [d, { open: '00:00', close: '23:59', closed: false }]));
      await fetch('/api/storefront-builder/draft', {
        method: 'PUT', headers: { ...h, 'X-Koji-Tenant-Id': tid },
        body: JSON.stringify({
          tenantId: tid,
          branding: { brandName: 'Artisan QA Bakehouse', tagline: 'Fresh bread daily', primaryColor: '#E85B19', cuisineCategory: 'Bakery', city: 'Malang', area: 'Ijen', address: 'Jl. Ijen 10' },
          seo: { metaTitle: 'Artisan QA Bakehouse', metaDescription: 'Order bread online' },
          openingHours: { forceClosed: false, timezone: 'Asia/Jakarta', days: allDays },
          sections: [
            { id: 'hero', type: 'hero', enabled: true, title: 'Artisan QA Bakehouse', subtitle: 'Naturally leavened loaves', ctaLabel: 'Browse Menu' },
            { id: 'promos', type: 'promotions', enabled: true, title: 'Active Offers' },
            { id: 'catalog', type: 'catalog', enabled: true, title: 'Fresh Daily Menu' },
          ],
          commerceSettings: { guestCheckoutEnabled: true, enabledModes: ['takeaway', 'pickup', 'delivery'], enabledPaymentMethods: ['gateway_sandbox', 'cash'], taxRatePct: 0, serviceFeePct: 0, minOrderIdr: 0, currency: 'IDR' },
        }),
      });
      await fetch('/api/storefront-builder/publish', { method: 'POST', headers: { ...h, 'X-Koji-Tenant-Id': tid }, body: JSON.stringify({ tenantId: tid }) });
      await fetch(`/api/platform/discovery/${tid}`, { method: 'PUT', headers: h, body: JSON.stringify({ isListedInDiscovery: true, isFeatured: true }) });
      return { tid };
    });
    expect(setupRes.tid).toBeTruthy();

    // 3. Verify Storefront Builder UI loads cleanly inside /enterprise
    await page.goto('/enterprise', { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: /Storefront Builder/i }).click();
    await expect(page.getByText(/2D Multi-Section Storefront Builder/i)).toBeVisible();

    // 4. Customer opens /discover on mobile 390px and clicks into /s/artisan-qa-bake
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/discover', { waitUntil: 'networkidle' });
    await expect(page.getByText(/Artisan QA Bakehouse/i).first()).toBeVisible();
    await page.getByText(/Artisan QA Bakehouse/i).first().click();

    await expect(page.getByRole('heading', { name: /Artisan QA Bakehouse/i }).first()).toBeVisible();
    await page.getByRole('button', { name: /^Add$/i }).first().click();
    await page.waitForTimeout(300);

    // Open cart drawer, apply voucher WELCOME10, checkout
    await page.getByRole('button', { name: /Cart/i }).click();
    await page.getByPlaceholder(/Voucher code/i).fill('WELCOME10');
    await page.getByRole('button', { name: /^Apply$/i }).click();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: /Proceed to Checkout/i }).click();

    await page.getByPlaceholder(/Full Name/i).fill('Rina Guest');
    await page.getByPlaceholder(/Phone \/ WhatsApp/i).fill('08123456789');
    await page.getByRole('button', { name: /Place Order/i }).click();

    // Tracking screen & SANDBOX payment confirmation
    await expect(page.getByText(/SANDBOX Payment Simulator/i)).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /Mark Paid/i }).click();
    await expect(page.getByText(/Payment: Paid/i).first()).toBeVisible();

    // Send live chat message on order
    await page.getByRole('button', { name: /Chat with Store/i }).click();
    await page.getByPlaceholder(/Type a message/i).fill('Please slice the bread!');
    await page.locator('form button[type="submit"]').click();
    await expect(page.getByText(/Please slice the bread!/i)).toBeVisible();

    const overflowCheck = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    expect(overflowCheck.sw).toBeLessThanOrEqual(overflowCheck.cw + 2);
    expect(errors).toEqual([]);
  });
});
