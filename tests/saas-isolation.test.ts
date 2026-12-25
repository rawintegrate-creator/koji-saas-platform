import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import { mountSaasPlatform } from '../server/saasRoutes';
import { KOJI_FLAGSHIP_BRANCH_ID, KOJI_FLAGSHIP_TENANT_ID, uid } from '../server/saasDb';
import type { ResolvedStaffCaller } from '../server/staffAuth';
import { broadcastLiveEvent, closeAllLiveClients, registerLiveStreamRoute } from '../server/liveHub';

interface TestServer {
  baseUrl: string;
  close: () => Promise<void>;
  db: ReturnType<typeof mountSaasPlatform>['saasDb']['db'];
  tmpDir: string;
}

const TEST_TOKENS: Record<string, ResolvedStaffCaller> = {
  platform_owner: {
    email: 'rawintegrate@gmail.com',
    role: 'owner',
    authSource: 'bearer',
    account: {
      id: 'acc_plat',
      name: 'RAW Platform Admin',
      phone: '',
      email: 'rawintegrate@gmail.com',
      authMethod: 'email',
      requestedRole: 'owner',
      role: 'owner',
      area: 'hq',
      status: 'approved',
      active: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  },
  koji_owner: {
    email: 'kojispace@gmail.com',
    role: 'owner',
    authSource: 'bearer',
    account: {
      id: 'acc_koji',
      name: 'Owner KOJI SPACE',
      phone: '',
      email: 'kojispace@gmail.com',
      authMethod: 'email',
      requestedRole: 'owner',
      role: 'owner',
      area: 'hq',
      status: 'approved',
      active: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  },
  tenant_a_owner: {
    email: 'owner@alphacafe.test',
    role: 'owner',
    authSource: 'bearer',
    account: {
      id: 'acc_a',
      name: 'Alpha Owner',
      phone: '',
      email: 'owner@alphacafe.test',
      authMethod: 'email',
      requestedRole: 'owner',
      role: 'owner',
      area: 'all',
      status: 'approved',
      active: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  },
  tenant_b_owner: {
    email: 'owner@betabakery.test',
    role: 'owner',
    authSource: 'bearer',
    account: {
      id: 'acc_b',
      name: 'Beta Owner',
      phone: '',
      email: 'owner@betabakery.test',
      authMethod: 'email',
      requestedRole: 'owner',
      role: 'owner',
      area: 'all',
      status: 'approved',
      active: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  },
  tenant_a_branch1_staff: {
    email: 'kasir1@alphacafe.test',
    role: 'kasir',
    authSource: 'bearer',
    account: {
      id: 'acc_k1',
      name: 'Alpha Kasir Branch 1',
      phone: '',
      email: 'kasir1@alphacafe.test',
      authMethod: 'email',
      requestedRole: 'kasir',
      role: 'kasir',
      area: 'bar',
      status: 'approved',
      active: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  },
};

async function startTestServer(): Promise<TestServer> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'koji-saas-test-'));
  const dbPath = path.join(tmpDir, 'test.sqlite');
  const app = express();
  app.use(express.json());

  const mounted = mountSaasPlatform(
    app,
    tmpDir,
    async (req) => {
      const auth = String(req.headers.authorization || '');
      const key = auth.replace(/^Bearer\s+/i, '').trim();
      return TEST_TOKENS[key] || null;
    },
    () => true,
    { dbPath }
  );
  registerLiveStreamRoute(app, mounted.resolveStreamScope);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    db: mounted.saasDb.db,
    tmpDir,
    close: async () => {
      closeAllLiveClients();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      mounted.saasDb.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    },
  };
}

async function api(
  baseUrl: string,
  method: string,
  urlPath: string,
  opts?: { token?: string; tenantId?: string; branchId?: string; body?: unknown }
) {
  const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
  if (opts?.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts?.tenantId) headers['X-Tenant-Id'] = opts.tenantId;
  if (opts?.branchId) headers['X-Branch-Id'] = opts.branchId;
  if (opts?.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: opts?.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, json, headers: res.headers };
}

describe('KOJI Multi-Tenant SaaS Security, Website Builder & Native Commerce', () => {
  let srv: TestServer;
  let tenantAId = '';
  let tenantABranch1Id = '';
  let tenantABranch2Id = '';
  let tenantBId = '';
  let tenantAProductId = '';
  let tenantBProductId = '';
  let tenantAOrderId = '';
  let tenantAConvId = '';

  before(async () => {
    srv = await startTestServer();
  });

  after(async () => {
    await srv.close();
  });

  it('seeds KOJI SPACE as flagship_3d tenant in pending_verification (never fake ACTIVE)', async () => {
    const res = await api(srv.baseUrl, 'GET', '/api/super-admin/tenants', { token: 'platform_owner' });
    assert.equal(res.status, 200);
    const koji = res.json.tenants.find((t: any) => t.id === KOJI_FLAGSHIP_TENANT_ID);
    assert.ok(koji, 'KOJI SPACE tenant must exist');
    assert.equal(koji.is_flagship, true);
    assert.equal(koji.website_type, 'flagship_3d');
    assert.equal(koji.status, 'pending_verification');

    // Public site API confirms flagship_3d separation
    const pub = await api(srv.baseUrl, 'GET', '/api/public/sites/koji-space');
    assert.equal(pub.status, 200);
    assert.equal(pub.json.websiteType, 'flagship_3d');

    // Verify & activate using real DB invariants
    const act = await api(srv.baseUrl, 'POST', `/api/super-admin/tenants/${KOJI_FLAGSHIP_TENANT_ID}/verify-and-activate`, {
      token: 'platform_owner',
    });
    assert.equal(act.status, 200);
    assert.equal(act.json.status, 'active');
    assert.equal(act.json.checks.hasActiveBranch, true);
    assert.equal(act.json.checks.hasActiveOwnerMembership, true);
    assert.ok(KOJI_FLAGSHIP_BRANCH_ID);
  });

  it('provisions two independent standard_builder tenants (Alpha Cafe & Beta Bakery)', async () => {
    const a = await api(srv.baseUrl, 'POST', '/api/super-admin/tenants', {
      token: 'platform_owner',
      body: { name: 'Alpha Cafe', slug: 'alpha-cafe', ownerEmail: 'owner@alphacafe.test', templateId: 'cafe', planCode: 'growth' },
    });
    assert.equal(a.status, 201);
    tenantAId = a.json.tenant.id;
    tenantABranch1Id = a.json.primaryBranchId;
    assert.equal(a.json.tenant.website_type, 'standard_builder');

    const b = await api(srv.baseUrl, 'POST', '/api/super-admin/tenants', {
      token: 'platform_owner',
      body: { name: 'Beta Bakery', slug: 'beta-bakery', ownerEmail: 'owner@betabakery.test', templateId: 'bakery', planCode: 'starter' },
    });
    assert.equal(b.status, 201);
    tenantBId = b.json.tenant.id;
    assert.equal(b.json.tenant.website_type, 'standard_builder');

    // Add second branch for Alpha Cafe and assign restricted kasir to Branch 1 only
    const br2 = await api(srv.baseUrl, 'POST', '/api/saas/branches', {
      token: 'tenant_a_owner',
      tenantId: tenantAId,
      body: { name: 'Alpha Cafe — Branch 2', code: 'BR2' },
    });
    assert.equal(br2.status, 201);
    tenantABranch2Id = br2.json.branch.id;

    const mem = await api(srv.baseUrl, 'POST', '/api/saas/members', {
      token: 'tenant_a_owner',
      tenantId: tenantAId,
      body: { email: 'kasir1@alphacafe.test', role: 'kasir', branchScope: 'restricted', branchIds: [tenantABranch1Id] },
    });
    assert.equal(mem.status, 201);
  });

  it('blocks privilege escalation: tenant owners cannot access Super Admin APIs', async () => {
    const r1 = await api(srv.baseUrl, 'GET', '/api/super-admin/overview', { token: 'tenant_a_owner' });
    assert.equal(r1.status, 403);
    assert.equal(r1.json.code, 'PLATFORM_FORBIDDEN');

    const r2 = await api(srv.baseUrl, 'POST', '/api/super-admin/tenants', {
      token: 'tenant_b_owner',
      body: { name: 'Evil', ownerEmail: 'evil@test.com' },
    });
    assert.equal(r2.status, 403);

    const r3 = await api(srv.baseUrl, 'GET', '/api/super-admin/backup/export', { token: 'tenant_a_owner' });
    assert.equal(r3.status, 403);
  });

  it('enforces website builder draft/publish/rollback isolation (drafts never leak)', async () => {
    // Draft is NOT public before publishing
    const beforePub = await api(srv.baseUrl, 'GET', '/api/public/sites/alpha-cafe');
    assert.equal(beforePub.status, 404);
    assert.equal(beforePub.json.code, 'WEBSITE_NOT_PUBLISHED');

    const cfg = await api(srv.baseUrl, 'GET', '/api/website/config', { token: 'tenant_a_owner', tenantId: tenantAId });
    assert.equal(cfg.status, 200);
    const draftV1 = cfg.json.config.draft;
    draftV1.brand.siteName = 'Alpha Cafe v1 Published';

    await api(srv.baseUrl, 'PUT', '/api/website/draft', { token: 'tenant_a_owner', tenantId: tenantAId, body: { draft: draftV1 } });
    const pub1 = await api(srv.baseUrl, 'POST', '/api/website/publish', { token: 'tenant_a_owner', tenantId: tenantAId, body: { note: 'Initial launch' } });
    assert.equal(pub1.status, 200);
    assert.equal(pub1.json.publishedVersion, 1);

    // Edit draft to v2 WITHOUT publishing — public endpoint must STILL show v1!
    const draftV2 = structuredClone(draftV1);
    draftV2.brand.siteName = 'SECRET UNPUBLISHED DRAFT';
    await api(srv.baseUrl, 'PUT', '/api/website/draft', { token: 'tenant_a_owner', tenantId: tenantAId, body: { draft: draftV2 } });
    const publicCheck = await api(srv.baseUrl, 'GET', '/api/public/sites/alpha-cafe');
    assert.equal(publicCheck.status, 200);
    assert.equal(publicCheck.json.siteConfig.brand.siteName, 'Alpha Cafe v1 Published');

    // Publish v2 then safely roll back to v1
    await api(srv.baseUrl, 'POST', '/api/website/publish', { token: 'tenant_a_owner', tenantId: tenantAId, body: { note: 'v2' } });
    const rb = await api(srv.baseUrl, 'POST', '/api/website/rollback/1', { token: 'tenant_a_owner', tenantId: tenantAId });
    assert.equal(rb.status, 200);
    const afterRb = await api(srv.baseUrl, 'GET', '/api/public/sites/alpha-cafe');
    assert.equal(afterRb.json.siteConfig.brand.siteName, 'Alpha Cafe v1 Published');
  });

  it('protects KOJI SPACE flagship 3D website from standard builder overwrite', async () => {
    const res = await api(srv.baseUrl, 'PUT', '/api/website/draft', {
      token: 'koji_owner',
      tenantId: KOJI_FLAGSHIP_TENANT_ID,
      body: { draft: { templateId: 'fast_food' } },
    });
    assert.equal(res.status, 400);
    assert.equal(res.json.code, 'FLAGSHIP_3D_PROTECTED');
  });

  it('executes native KOJI Commerce lifecycle: product, discount, server-side checkout, no fake payment, refund & analytics', async () => {
    const pA = await api(srv.baseUrl, 'POST', '/api/commerce/products', {
      token: 'tenant_a_owner',
      tenantId: tenantAId,
      body: { title: 'Alpha Latte', sku: 'ALP-1', priceIdr: 40000, costIdr: 15000, stockQty: 20, status: 'active' },
    });
    assert.equal(pA.status, 201);
    tenantAProductId = pA.json.product.id;

    const pB = await api(srv.baseUrl, 'POST', '/api/commerce/products', {
      token: 'tenant_b_owner',
      tenantId: tenantBId,
      body: { title: 'Beta Croissant', sku: 'BET-1', priceIdr: 30000, stockQty: 15, status: 'active' },
    });
    assert.equal(pB.status, 201);
    tenantBProductId = pB.json.product.id;

    const disc = await api(srv.baseUrl, 'POST', '/api/commerce/discounts', {
      token: 'tenant_a_owner',
      tenantId: tenantAId,
      body: { code: 'OPEN10', title: 'Opening 10%', discountType: 'percentage', value: 10, minOrderIdr: 50000 },
    });
    assert.equal(disc.status, 201);

    // Client tries to tamper unitPrice=1 — server ignores it and computes strictly from DB!
    const chk = await api(srv.baseUrl, 'POST', '/api/public/sites/alpha-cafe/checkout', {
      body: {
        customerName: 'Dina',
        customerPhone: '081234567890',
        fulfillmentType: 'pickup',
        discountCode: 'OPEN10',
        items: [{ productId: tenantAProductId, quantity: 2, unitPrice: 1 }],
      },
    });
    assert.equal(chk.status, 201);
    tenantAOrderId = chk.json.orderId;
    assert.equal(chk.json.subtotalIdr, 80000);
    assert.equal(chk.json.discountIdr, 8000);
    assert.equal(chk.json.taxIdr, Math.round(72000 * 0.11));
    assert.equal(chk.json.totalIdr, 72000 + Math.round(72000 * 0.11));
    // Payment is NEVER faked as paid
    assert.equal(chk.json.paymentStatus, 'awaiting_payment');

    // CSV export works and includes only Alpha's products
    const csv = await api(srv.baseUrl, 'GET', '/api/commerce/products/export.csv', {
      token: 'tenant_a_owner',
      tenantId: tenantAId,
    });
    assert.equal(csv.status, 200);
    assert.match(String(csv.json), /Alpha Latte/);
    assert.doesNotMatch(String(csv.json), /Beta Croissant/);

    // Analytics reflect real SQL order
    const an = await api(srv.baseUrl, 'GET', '/api/commerce/analytics', { token: 'tenant_a_owner', tenantId: tenantAId });
    assert.equal(an.status, 200);
    assert.equal(an.json.metrics.grossSalesIdr, 80000);
    assert.equal(an.json.metrics.validOrders, 1);

    // Refund lifecycle
    const ref = await api(srv.baseUrl, 'PATCH', `/api/commerce/orders/${tenantAOrderId}`, {
      token: 'tenant_a_owner',
      tenantId: tenantAId,
      body: { status: 'cancelled', paymentStatus: 'refunded', refundAmountIdr: chk.json.totalIdr },
    });
    assert.equal(ref.status, 200);
  });

  it('strictly blocks cross-tenant access and client-supplied tenantId spoofing', async () => {
    // Tenant A tries to spoof X-Tenant-Id = tenantB
    const spoof = await api(srv.baseUrl, 'GET', '/api/commerce/products', {
      token: 'tenant_a_owner',
      tenantId: tenantBId,
    });
    assert.equal(spoof.status, 403);
    assert.equal(spoof.json.code, 'TENANT_ACCESS_DENIED');

    // Tenant A tries to delete Tenant B's product using Tenant A's valid header
    const delCross = await api(srv.baseUrl, 'DELETE', `/api/commerce/products/${tenantBProductId}`, {
      token: 'tenant_a_owner',
      tenantId: tenantAId,
    });
    assert.equal(delCross.status, 404);

    // Tenant B tries to read Tenant A's order
    const readOrd = await api(srv.baseUrl, 'GET', `/api/commerce/orders/${tenantAOrderId}`, {
      token: 'tenant_b_owner',
      tenantId: tenantBId,
    });
    assert.equal(readOrd.status, 404);

    // Tenant A creates inbox conversation; Tenant B cannot read it
    const conv = await api(srv.baseUrl, 'POST', '/api/inbox/conversations', {
      token: 'tenant_a_owner',
      tenantId: tenantAId,
      body: { customerName: 'Guest A', message: 'Where is my coffee?' },
    });
    assert.equal(conv.status, 201);
    tenantAConvId = conv.json.id;

    const crossConv = await api(srv.baseUrl, 'GET', `/api/inbox/conversations/${tenantAConvId}/messages`, {
      token: 'tenant_b_owner',
      tenantId: tenantBId,
    });
    assert.equal(crossConv.status, 404);

    // Public checkout for Beta CANNOT buy Alpha's product
    const crossCheckout = await api(srv.baseUrl, 'POST', '/api/public/sites/alpha-cafe/checkout', {
      body: {
        customerName: 'Attacker',
        customerPhone: '080000',
        fulfillmentType: 'pickup',
        items: [{ productId: tenantBProductId, quantity: 1 }],
      },
    });
    assert.equal(crossCheckout.status, 400);
  });

  it('enforces branch-level authorization for restricted members', async () => {
    // Allowed branch 1
    const ok = await api(srv.baseUrl, 'GET', '/api/commerce/products', {
      token: 'tenant_a_branch1_staff',
      tenantId: tenantAId,
      branchId: tenantABranch1Id,
    });
    assert.equal(ok.status, 200);

    // Forbidden branch 2
    const denied = await api(srv.baseUrl, 'GET', '/api/commerce/products', {
      token: 'tenant_a_branch1_staff',
      tenantId: tenantAId,
      branchId: tenantABranch2Id,
    });
    assert.equal(denied.status, 403);
    assert.equal(denied.json.code, 'BRANCH_ACCESS_DENIED');

    // Cross-tenant branch ID rejected
    const crossBranch = await api(srv.baseUrl, 'GET', '/api/commerce/products', {
      token: 'tenant_a_owner',
      tenantId: tenantAId,
      branchId: KOJI_FLAGSHIP_BRANCH_ID,
    });
    assert.equal(crossBranch.status, 403);
    assert.equal(crossBranch.json.code, 'BRANCH_TENANT_MISMATCH');
  });

  it('requires time-limited, reason-coded audited support grant for platform operator access to tenant data', async () => {
    // Without grant -> denied
    const noGrant = await api(srv.baseUrl, 'GET', '/api/commerce/products', {
      token: 'platform_owner',
      tenantId: tenantAId,
    });
    assert.equal(noGrant.status, 403);

    // Create valid grant -> allowed read (audited)
    const grant = await api(srv.baseUrl, 'POST', '/api/super-admin/support-grants', {
      token: 'platform_owner',
      body: { tenantId: tenantAId, reason: 'Investigating order sync ticket #441', durationMinutes: 15 },
    });
    assert.equal(grant.status, 201);

    const withGrant = await api(srv.baseUrl, 'GET', '/api/commerce/products', {
      token: 'platform_owner',
      tenantId: tenantAId,
    });
    assert.equal(withGrant.status, 200);

    // Grant is read-only (cannot mutate tenant products!)
    const mutateWithGrant = await api(srv.baseUrl, 'POST', '/api/commerce/products', {
      token: 'platform_owner',
      tenantId: tenantAId,
      body: { title: 'Injected', priceIdr: 1000 },
    });
    assert.equal(mutateWithGrant.status, 403);

    // Revoke grant -> denied again
    await api(srv.baseUrl, 'POST', `/api/super-admin/support-grants/${grant.json.grant.id}/revoke`, {
      token: 'platform_owner',
    });
    const afterRevoke = await api(srv.baseUrl, 'GET', '/api/commerce/products', {
      token: 'platform_owner',
      tenantId: tenantAId,
    });
    assert.equal(afterRevoke.status, 403);
  });

  it('honestly reports unconfigured external AI and messaging channels', async () => {
    const ai = await api(srv.baseUrl, 'GET', '/api/ai/overview', { token: 'tenant_a_owner', tenantId: tenantAId });
    assert.equal(ai.status, 200);
    assert.equal(ai.json.provider.status, 'not_configured');

    const inbox = await api(srv.baseUrl, 'GET', '/api/inbox/overview', { token: 'tenant_a_owner', tenantId: tenantAId });
    const wa = inbox.json.channels.find((c: any) => c.channel === 'whatsapp');
    assert.equal(wa.status, 'not_configured');
  });

  it('isolates realtime SSE events strictly by tenant', async () => {
    const receivedA: string[] = [];
    const receivedB: string[] = [];
    const ctrlA = new AbortController();
    const ctrlB = new AbortController();

    const connect = async (token: string, tenantId: string, bucket: string[], signal: AbortSignal) => {
      const res = await fetch(`${srv.baseUrl}/api/live/events`, {
        headers: { Authorization: `Bearer ${token}`, 'X-Tenant-Id': tenantId },
        signal,
      });
      const reader = res.body!.getReader();
      const dec = new TextDecoder();
      void (async () => {
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            bucket.push(dec.decode(value));
          }
        } catch {
          // aborted
        }
      })();
    };

    await connect('tenant_a_owner', tenantAId, receivedA, ctrlA.signal);
    await connect('tenant_b_owner', tenantBId, receivedB, ctrlB.signal);
    await new Promise((r) => setTimeout(r, 120));

    broadcastLiveEvent('saas:commerce_updated', { tenantId: tenantAId, secret: 'ALPHA_ONLY' });
    await new Promise((r) => setTimeout(r, 150));

    ctrlA.abort();
    ctrlB.abort();

    assert.match(receivedA.join(''), /ALPHA_ONLY/);
    assert.doesNotMatch(receivedB.join(''), /ALPHA_ONLY/);
    assert.ok(uid('chk'));
  });
});
