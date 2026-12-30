import crypto from 'node:crypto';
import { expect, test } from '@playwright/test';

test.describe('KOJI Public Commerce & Multi-Tenant Storefront E2E', () => {
  test('Public Store Discovery (/discover) renders cleanly on desktop & mobile with zero overflow', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.getByRole('link', { name: /Explore Stores/i })).toBeVisible();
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

  test('End-to-End Guest Commerce Journey: Provision Tenant -> Storefront Builder Publish -> Discovery -> Cart -> Voucher -> Checkout -> Sandbox Pay -> Track -> Chat', async ({ page, browser }) => {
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

    // 3. Verify Superadmin Dark Mode toggle + Commerce Entitlements UI toggles + Storefront Builder + Live Tenant Menu UI
    await page.goto('/platform', { waitUntil: 'networkidle' });
    const themeBtn = page.getByTestId('koji-theme-toggle');
    await expect(themeBtn).toBeVisible();
    await themeBtn.click();
    await expect(page.locator('html')).toHaveClass(/koji-dark/);
    await themeBtn.click();
    await expect(page.locator('html')).not.toHaveClass(/koji-dark/);

    await page.getByRole('button', { name: /Tenant 360/i }).first().click();
    await expect(page.getByText(/Backend-Enforced Commerce Entitlements/i)).toBeVisible();

    await page.goto('/enterprise', { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: /Storefront Builder/i }).click();
    await expect(page.getByText(/2D Multi-Section Storefront Builder/i)).toBeVisible();
    await expect(page.getByText(/Live Tenant Menu & Products/i)).toBeVisible();

    // 4. Genuine unauthenticated Guest opens /discover on mobile 390px (fresh browser context — ZERO staff cookies!)
    const guestCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const guestPage = await guestCtx.newPage();
    guestPage.on('pageerror', (e) => errors.push(e.message));

    await guestPage.goto('/discover', { waitUntil: 'networkidle' });
    await expect(guestPage.getByText(/Artisan QA Bakehouse/i).first()).toBeVisible();
    await guestPage.getByText(/Artisan QA Bakehouse/i).first().click();

    await expect(guestPage.getByRole('heading', { name: /Artisan QA Bakehouse/i }).first()).toBeVisible();
    await guestPage.getByRole('button', { name: /^Add$/i }).first().click();
    await guestPage.waitForTimeout(300);

    // Open cart drawer, apply voucher WELCOME10, checkout (uses X-Cart-Token)
    await guestPage.getByRole('button', { name: /Cart/i }).click();
    await guestPage.getByPlaceholder(/Voucher code/i).fill('WELCOME10');
    await guestPage.getByRole('button', { name: /^Apply$/i }).click();
    await guestPage.waitForTimeout(300);
    await guestPage.getByRole('button', { name: /Proceed to Checkout/i }).click();

    await guestPage.getByPlaceholder(/Full Name/i).fill('Rina Guest');
    await guestPage.getByPlaceholder(/Phone \/ WhatsApp/i).fill('08123456789');
    await guestPage.getByRole('button', { name: /Place Order/i }).click();

    // Tracking screen: verify SANDBOX hard-lock in NODE_ENV=production (must reject 403!),
    // then settle legitimately via signed HMAC-SHA256 webhook + refresh UI!
    await expect(guestPage.getByText(/Order #/i)).toBeVisible({ timeout: 10_000 });
    const [sandboxResp] = await Promise.all([
      guestPage.waitForResponse((r) => r.url().includes('/sandbox-action') && r.request().method() === 'POST'),
      guestPage.getByRole('button', { name: /Mark Paid/i }).click(),
    ]);
    expect(sandboxResp.status()).toBe(403);

    // Fetch created order & payment via operator session to simulate signed gateway webhook callback
    const ordData = await page.evaluate(async (tid) => {
      const r = await fetch(`/api/storefront-builder/config?tenantId=${encodeURIComponent(tid)}`, {
        headers: { 'X-Koji-Tenant-Id': tid },
      });
      const b = await r.json();
      return b.orders?.[0];
    }, setupRes.tid);
    expect(ordData?.paymentId).toBeTruthy();

    const whPayload = JSON.stringify({
      tenantId: setupRes.tid,
      paymentId: ordData.paymentId,
      eventId: `pw-evt-${Date.now()}`,
      amountIdr: ordData.pricing.grandTotalIdr,
      status: 'Paid',
    });
    const whSig = crypto
      .createHmac('sha256', 'koji-playwright-e2e-ephemeral-webhook-secret-32chars')
      .update(whPayload)
      .digest('hex');
    const whRes = await guestPage.request.post('/api/commerce/payments/webhook', {
      headers: {
        'Content-Type': 'application/json',
        'x-koji-payment-signature': whSig,
        'x-koji-payment-timestamp': String(Math.floor(Date.now() / 1000)),
      },
      data: whPayload,
    });
    // Verify Realtime SSE connects and auto-pushes `Payment: Paid` WITHOUT clicking Refresh Status!
    await expect(guestPage.getByTestId('order-sse-status')).toContainText(/Live Updates/i, { timeout: 10_000 });
    expect(whRes.status()).toBe(200);

    await expect(guestPage.getByText(/Payment: Paid/i).first()).toBeVisible({ timeout: 10_000 });

    // Send live chat message as pure unauthenticated guest (no staff cookie, no X-Koji-Tenant-Id)
    await guestPage.getByRole('button', { name: /Chat with Store/i }).click();
    await guestPage.getByPlaceholder(/Type a message/i).fill('Please slice the bread!');
    await guestPage.locator('form button[type="submit"]').click();
    await expect(guestPage.getByText(/Please slice the bread!/i)).toBeVisible();

    // Verify Agent Live Chat Inbox tab connects live SSE in /enterprise
    await page.getByRole('tab', { name: /Live Chat Inbox/i }).click();
    await expect(page.getByText(/Live Chat Inbox/i).first()).toBeVisible();
    await expect(page.getByTestId('inbox-sse-status')).toContainText(/Live/i, { timeout: 10_000 });

    const overflowCheck = await guestPage.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    expect(overflowCheck.sw).toBeLessThanOrEqual(overflowCheck.cw + 2);
    await guestCtx.close();
    expect(errors).toEqual([]);
  });
});
