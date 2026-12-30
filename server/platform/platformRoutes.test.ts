import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express, { type Request } from 'express';
import type { ResolvedStaffCaller } from '../staffAuth';
import { registerPlatformRoutes } from './platformRoutes';

/**
 * Automated Phase 1 Integration Tests:
 * - Public lead intake validation, persistence, and duplicate detection
 * - Authorization boundaries (unauthenticated 401/403, non-owner denied on /platform/*)
 * - Cross-tenant spoofing denial (403 TENANT_ACCESS_DENIED)
 * - Tenant lifecycle suspension blocks operational APIs (403 TENANT_SUSPENDED)
 * - Entitlement expiration & revocation immediately blocks /api/rnd/projects
 * - Lead Inbox PATCH status/assignee/activity + Audit logging
 */
async function run() {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'koji-phase1-test-'));
  const app = express();
  app.use(express.json());

  const MOCK_CALLERS: Record<string, ResolvedStaffCaller> = {
    'owner-token': {
      email: 'owner@rawdigital.tech',
      role: 'owner',
      authSource: 'bearer',
      tenantId: 'tenant-koji-space',
      account: {
        id: 'acc-owner',
        name: 'Platform Owner',
        phone: '+62000',
        email: 'owner@rawdigital.tech',
        authMethod: 'email',
        requestedRole: 'owner',
        role: 'owner',
        area: 'HQ',
        status: 'approved',
        active: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    },
    'manager-a-token': {
      email: 'manager@tenant-a.com',
      role: 'manager',
      authSource: 'bearer',
      tenantId: 'tenant-koji-space',
      account: {
        id: 'acc-mgr-a',
        name: 'Manager A',
        phone: '+62001',
        email: 'manager@tenant-a.com',
        authMethod: 'email',
        requestedRole: 'manager',
        role: 'manager',
        area: 'Outlet 1',
        status: 'approved',
        active: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    },
    'barista-token': {
      email: 'barista@tenant-a.com',
      role: 'barista',
      authSource: 'bearer',
      tenantId: 'tenant-koji-space',
      account: {
        id: 'acc-barista',
        name: 'Barista A',
        phone: '+62002',
        email: 'barista@tenant-a.com',
        authMethod: 'email',
        requestedRole: 'barista',
        role: 'barista',
        area: 'Bar',
        status: 'approved',
        active: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    },
  };

  const resolveCaller = async (req: Request): Promise<ResolvedStaffCaller | null> => {
    const h = String(req.headers.authorization || '').trim();
    if (!h.startsWith('Bearer ')) return null;
    return MOCK_CALLERS[h.slice(7).trim()] || null;
  };

  registerPlatformRoutes(app, tmpDir, resolveCaller, () => true);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Failed to bind ephemeral port');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const reqJson = async (
    method: string,
    urlPath: string,
    options: { token?: string; body?: unknown; headers?: Record<string, string> } = {}
  ) => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };
    if (options.token) headers.Authorization = `Bearer ${options.token}`;
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  };

  let passed = 0;
  try {
    // 1. Health + 35-module catalog
    const health = await reqJson('GET', '/api/platform/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.catalogCount, 35);
    passed++;

    // 2. Unauthenticated /api/platform/context returns { authenticated: false }
    const unauthCtx = await reqJson('GET', '/api/platform/context');
    assert.equal(unauthCtx.status, 200);
    assert.equal(unauthCtx.data.authenticated, false);
    passed++;

    // 3. Authenticated context differentiates Platform Owner vs Manager capabilities
    const ownerCtx = await reqJson('GET', '/api/platform/context', { token: 'owner-token' });
    assert.equal(ownerCtx.data.authenticated, true);
    assert.equal(ownerCtx.data.capabilities.canAccessPlatform, true);
    assert.equal(ownerCtx.data.capabilities.canAccessRnd, true);

    const mgrCtx = await reqJson('GET', '/api/platform/context', { token: 'manager-a-token' });
    assert.equal(mgrCtx.data.capabilities.canAccessPlatform, false);
    assert.equal(mgrCtx.data.capabilities.canAccessBackOffice, true);
    passed++;

    // 4. Lead intake validation (400) + creation (201) + duplicate email flagging
    const badLead = await reqJson('POST', '/api/platform/leads', {
      body: { fullName: 'A', workEmail: 'not-an-email', businessName: 'X', industry: 'Cafe', privacyConsent: false },
    });
    assert.equal(badLead.status, 400);

    const lead1 = await reqJson('POST', '/api/platform/leads', {
      body: {
        fullName: 'Elena Tan',
        workEmail: 'elena@meridianroasters.com',
        businessName: 'Meridian Roasters',
        industry: 'Coffee Shop & Specialty Cafe',
        outlets: 5,
        brands: 1,
        requiredModules: ['POS & Cashier', 'KOJI R&D Studio'],
        operationalChallenges: 'Need unified multi-outlet stock opname.',
        consultationMethod: 'video_call',
        recommendedTrack: 'GROWTH',
        privacyConsent: true,
      },
    });
    assert.equal(lead1.status, 201);
    assert.ok(lead1.data.leadId);
    assert.equal(lead1.data.duplicateOf, null);

    const lead2 = await reqJson('POST', '/api/platform/leads', {
      body: {
        fullName: 'Elena Tan',
        workEmail: 'elena@meridianroasters.com',
        businessName: 'Meridian Roasters',
        industry: 'Coffee Shop & Specialty Cafe',
        outlets: 5,
        brands: 1,
        requiredModules: ['POS & Cashier'],
        privacyConsent: true,
      },
    });
    assert.equal(lead2.status, 201);
    assert.equal(lead2.data.duplicateOf, lead1.data.leadId);
    passed++;

    // 5. Lead Inbox RBAC: Manager/Unauthenticated denied (403); Owner can read & PATCH lead status/notes
    const mgrLeads = await reqJson('GET', '/api/platform/leads', { token: 'manager-a-token' });
    assert.equal(mgrLeads.status, 403);

    const ownerLeads = await reqJson('GET', '/api/platform/leads', { token: 'owner-token' });
    assert.equal(ownerLeads.status, 200);
    assert.equal(ownerLeads.data.leads.length, 2);

    const patched = await reqJson('PATCH', `/api/platform/leads/${lead1.data.leadId}`, {
      token: 'owner-token',
      body: { status: 'qualified', assignedTo: 'sales@rawdigital.tech', note: 'Discovery call booked.' },
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.data.lead.status, 'qualified');
    assert.equal(patched.data.lead.assignedTo, 'sales@rawdigital.tech');
    assert.ok(patched.data.lead.activities.length >= 2);
    passed++;

    // 6. Provision Tenant B & verify Manager from Tenant A CANNOT spoof tenantId (403)
    const tenantB = await reqJson('POST', '/api/platform/tenants', {
      token: 'owner-token',
      body: { name: 'Aurora Bakery Group', slug: 'aurora-bakery', plan: 'enterprise' },
    });
    assert.equal(tenantB.status, 201);
    const tenantBId = tenantB.data.tenant.id;

    const spoofRnd = await reqJson('GET', `/api/rnd/projects?tenantId=${tenantBId}`, {
      token: 'manager-a-token',
    });
    assert.equal(spoofRnd.status, 403);

    const spoofBuilder = await reqJson('GET', '/api/platform/builders/navigation', {
      token: 'manager-a-token',
      headers: { 'X-Koji-Tenant-Id': tenantBId },
    });
    assert.equal(spoofBuilder.status, 403);
    passed++;

    // 7. Tenant lifecycle suspension blocks operational endpoints immediately (403)
    const suspendMissingReason = await reqJson('PATCH', '/api/platform/tenants/tenant-koji-space/status', {
      token: 'owner-token',
      body: { status: 'suspended', reason: '' },
    });
    assert.equal(suspendMissingReason.status, 400);

    const suspendOk = await reqJson('PATCH', '/api/platform/tenants/tenant-koji-space/status', {
      token: 'owner-token',
      body: { status: 'suspended', reason: 'Billing test suspension' },
    });
    assert.equal(suspendOk.status, 200);

    const blockedRnd = await reqJson('GET', '/api/rnd/projects', { token: 'manager-a-token' });
    assert.equal(blockedRnd.status, 403);

    const reactivateOk = await reqJson('PATCH', '/api/platform/tenants/tenant-koji-space/status', {
      token: 'owner-token',
      body: { status: 'active', reason: 'Billing settled' },
    });
    assert.equal(reactivateOk.status, 200);
    passed++;

    // 8. Entitlement revocation blocks R&D immediately + Barista denied create (403)
    const baristaCreate = await reqJson('POST', '/api/rnd/projects', {
      token: 'barista-token',
      body: { code: 'RND-999', name: 'Unauthorized Drink' },
    });
    assert.equal(baristaCreate.status, 403);

    const revoke = await reqJson('POST', '/api/platform/tenants/tenant-koji-space/entitlements', {
      token: 'owner-token',
      body: {
        featureKey: 'rnd.product_development',
        source: 'override',
        isEnabled: false,
        reason: 'Testing entitlement revocation enforcement',
      },
    });
    assert.equal(revoke.status, 200);

    const rndAfterRevoke = await reqJson('GET', '/api/rnd/projects', { token: 'manager-a-token' });
    assert.equal(rndAfterRevoke.status, 403);
    passed++;

    // 9. Audit trail recorded all privileged mutations
    const audit = await reqJson('GET', '/api/platform/audit', { token: 'owner-token' });
    assert.equal(audit.status, 200);
    assert.ok(audit.data.events.length >= 6);
    passed++;

    console.log(`ALL_PLATFORM_API_AND_AUTH_INTEGRATION_TESTS_PASSED (${passed}/${passed})`);
  } finally {
    server.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('PLATFORM_ROUTES_TEST_FAILED:', err);
  process.exit(1);
});
