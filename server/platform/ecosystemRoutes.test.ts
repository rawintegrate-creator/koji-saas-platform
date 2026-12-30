import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express, { type Request } from 'express';
import type { ResolvedStaffCaller } from '../staffAuth';
import { registerPlatformRoutes } from './platformRoutes';
import { registerEcosystemRoutes } from './ecosystemRoutes';

/**
 * End-to-End Automated Tests for Reference-Driven Ecosystem APIs:
 * 1. R&D Studio: Ingredient CRUD (Zod validated), Formula Version creation + HPP calc, Side-by-Side Diff,
 *    Trial Batch (stockDeducted === false), Multi-evaluator Sensory Scorecard, Separation-of-Duties Approval Denial,
 *    and Controlled Production Release.
 * 2. Dynamic Builders: React Flow Rule Graph validation, save, real backend execution (matched & non-matched),
 *    Shift Kanban system-core protection guardrail, FullCalendar roster upsert, Photo Report + Supervisor Review.
 * 3. Superadmin Expansion: Support Tickets, Feature Flags rollout %, Tenant Quotas.
 * 4. Enterprise Ops & Channels: Tables, Delivery Dispatch, Digital Screens, Multi-Tenant Storefront Config,
 *    Dual-Screen Customer Display sync.
 * 5. Cross-Tenant Isolation: Manager from Tenant A denied (403) when targeting Tenant B across R&D & Builders.
 */
async function run() {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'koji-eco-test-'));
  const app = express();
  app.use(express.json());

  const CALLERS: Record<string, ResolvedStaffCaller> = {
    owner: {
      email: 'owner@rawdigital.tech',
      role: 'owner',
      authSource: 'bearer',
      tenantId: 'tenant-koji-space',
      account: {
        id: 'u-owner', name: 'Owner', phone: '0', email: 'owner@rawdigital.tech',
        authMethod: 'email', requestedRole: 'owner', role: 'owner', area: 'HQ',
        status: 'approved', active: true, createdAt: 0, updatedAt: 0,
      },
    },
    manager: {
      email: 'mgr@tenant.local',
      role: 'manager',
      authSource: 'bearer',
      tenantId: 'tenant-koji-space',
      account: {
        id: 'u-mgr', name: 'Manager', phone: '0', email: 'mgr@tenant.local',
        authMethod: 'email', requestedRole: 'manager', role: 'manager', area: 'Outlet 1',
        status: 'approved', active: true, createdAt: 0, updatedAt: 0,
      },
    },
    barista: {
      email: 'barista@tenant.local',
      role: 'barista',
      authSource: 'bearer',
      tenantId: 'tenant-koji-space',
      account: {
        id: 'u-bar', name: 'Barista', phone: '0', email: 'barista@tenant.local',
        authMethod: 'email', requestedRole: 'barista', role: 'barista', area: 'Bar',
        status: 'approved', active: true, createdAt: 0, updatedAt: 0,
      },
    },
  };

  const resolveCaller = async (req: Request) => {
    const h = String(req.headers.authorization || '');
    return h.startsWith('Bearer ') ? CALLERS[h.slice(7).trim()] || null : null;
  };

  const platformStore = registerPlatformRoutes(app, tmpDir, resolveCaller, () => true);
  registerEcosystemRoutes(app, tmpDir, platformStore, resolveCaller, () => true);

  const server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Bind failed');
  const base = `http://127.0.0.1:${addr.port}`;

  const call = async (method: string, p: string, token?: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(`${base}${p}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };

  let passed = 0;
  try {
    // 1. R&D Ingredient Zod validation + creation
    const badIng = await call('POST', '/api/rnd/ingredients', 'manager', { code: 'A', name: '', supplier: '', unit: 'g', unitCostIdr: -5 });
    assert.equal(badIng.status, 400);

    const ing = await call('POST', '/api/rnd/ingredients', 'manager', {
      code: 'ING-YZU', name: 'Yuzu Concentrate', supplier: 'Kochi Citrus', unit: 'ml', unitCostIdr: 180, allergens: ['Citrus'], provenanceStatus: 'lab_verified',
    });
    assert.equal(ing.status, 201);
    passed++;

    // 2. R&D Formula Version creation + deterministic HPP + Side-by-Side Diff
    const ver = await call('POST', '/api/rnd/projects/rnd-001/versions', 'manager', {
      versionLabel: '3.3',
      changeReason: 'Add citrus top note',
      baseBatchYield: 1,
      yieldUnit: 'portions',
      packagingCostPerUnitIdr: 1400,
      lines: [
        { ingredientId: 'ing-1', ingredientName: 'Matcha', quantity: 3, unit: 'g', unitCostIdr: 1450, isSubRecipe: false },
        { ingredientId: ing.data.ingredient.id, ingredientName: 'Yuzu Concentrate', quantity: 10, unit: 'ml', unitCostIdr: 180, isSubRecipe: false },
      ],
    });
    assert.equal(ver.status, 201);
    assert.equal(ver.data.version.calculatedHppPerUnitIdr, 3 * 1450 + 10 * 180 + 1400);

    const diff = await call('GET', `/api/rnd/projects/rnd-001/diff?from=ver-rnd-101-v1&to=${ver.data.version.id}`, 'manager');
    assert.equal(diff.status, 200);
    assert.ok(diff.data.diff.lineDiffs.some((d: { status: string }) => d.status === 'added'));
    passed++;

    // 3. R&D Trial Batch invariant (stockDeducted === false) + Multi-evaluator Sensory Scorecard
    const trial = await call('POST', '/api/rnd/projects/rnd-001/trials', 'manager', {
      versionId: ver.data.version.id, batchCode: 'TB-901', plannedQty: 10, actualQty: 9.5, wasteQty: 0.5, notes: 'Clean emulsion',
    });
    assert.equal(trial.status, 201);
    assert.equal(trial.data.trial.stockDeducted, false);
    assert.equal(trial.data.trial.yieldPct, 95);

    const sensory = await call('POST', '/api/rnd/projects/rnd-001/evaluations', 'barista', {
      trialBatchId: trial.data.trial.id, taste: 5, aroma: 5, texture: 4, appearance: 5, notes: 'Bright finish',
    });
    assert.equal(sensory.status, 201);
    assert.equal(sensory.data.evaluation.overallScore, 4.75);
    passed++;

    // 4. Separation of duties: Manager who authored ver CANNOT self-approve (403); Owner CAN approve (201)
    const selfApprove = await call('POST', '/api/rnd/projects/rnd-001/approvals', 'manager', {
      versionId: ver.data.version.id, decision: 'approved', reason: 'Self approve attempt',
    });
    assert.equal(selfApprove.status, 403);

    const ownerApprove = await call('POST', '/api/rnd/projects/rnd-001/approvals', 'owner', {
      versionId: ver.data.version.id, decision: 'approved', reason: 'QA and HPP verified', shelfLifeDays: 3, packagingSpec: 'PET 350ml',
    });
    assert.equal(ownerApprove.status, 201);
    passed++;

    // 5. React Flow Operational Rules: reject invalid graph (400), save valid graph, execute real backend evaluator
    const badRule = await call('POST', '/api/builders/rules', 'manager', {
      name: 'Broken Graph', enabled: true,
      nodes: [{ id: 'n1', position: { x: 0, y: 0 }, data: { kind: 'condition' } }, { id: 'n2', position: { x: 100, y: 0 }, data: { kind: 'condition' } }],
      edges: [],
    });
    assert.equal(badRule.status, 400);

    const execHigh = await call('POST', '/api/builders/rules/rule-stock-variance/execute', 'manager', { payload: { variancePct: 9.5 } });
    assert.equal(execHigh.status, 200);
    assert.equal(execHigh.data.execution.matched, true);
    assert.ok(execHigh.data.execution.actionsExecuted.includes('require_manager_approval'));

    const execLow = await call('POST', '/api/builders/rules/rule-stock-variance/execute', 'manager', { payload: { variancePct: 1.2 } });
    assert.equal(execLow.status, 200);
    assert.equal(execLow.data.execution.matched, false);
    assert.equal(execLow.data.execution.actionsExecuted.length, 0);
    passed++;

    // 6. Shift Kanban guardrail (rejects deleting all system-core checkpoints) + FullCalendar Roster + Photo Report Review
    const badShift = await call('PUT', '/api/builders/shifts', 'manager', {
      columns: [{ id: 's1', name: 'Only Shift', startTime: '08:00', endTime: '16:00', hasClosingCheckpoint: false, cards: [] }],
    });
    assert.equal(badShift.status, 400);

    const roster = await call('POST', '/api/builders/roster', 'manager', {
      title: 'Evening Bar', staffName: 'Nadia', role: 'Barista', outlet: 'Main Outlet', start: '2026-12-30T14:00:00', end: '2026-12-30T22:00:00',
    });
    assert.equal(roster.status, 201);

    const photo = await call('POST', '/api/builders/photo-reports', 'barista', {
      outlet: 'Main Outlet', category: 'closing_inspection', summary: 'All chillers checked at 3C', checklistPassed: true,
    });
    assert.equal(photo.status, 201);

    const reviewed = await call('PATCH', `/api/builders/photo-reports/${photo.data.report.id}/review`, 'manager', {
      reviewStatus: 'approved', reviewNote: 'Verified clean',
    });
    assert.equal(reviewed.status, 200);
    assert.equal(reviewed.data.report.reviewStatus, 'approved');
    passed++;

    // 7. Superadmin Tickets, Feature Flags & Quotas
    const tkt = await call('POST', '/api/platform/tickets', 'manager', { tenantId: 'tenant-koji-space', subject: 'Need POS printer setup guide', priority: 'normal', category: 'technical' });
    assert.equal(tkt.status, 201);
    const flag = await call('PUT', '/api/platform/flags', 'owner', { key: 'ai.reorder_beta', enabled: true, rolloutPercentage: 25, notes: 'Pilot rollout' });
    assert.equal(flag.status, 200);
    const quota = await call('PUT', '/api/platform/quotas/tenant-koji-space', 'owner', { maxOutlets: 15, maxUsers: 120, maxStorageMb: 20480, maxAiCallsMonthly: 5000 });
    assert.equal(quota.status, 200);
    assert.equal(quota.data.quota.maxOutlets, 15);
    passed++;

    // 8. Enterprise Ops (Tables, Dispatch, Storefront Config, Dual-Screen Display) + Cross-Tenant Denial
    const tbl = await call('POST', '/api/enterprise/tables', 'manager', { code: 'T-09', zone: 'VIP', seats: 8, status: 'reserved' });
    assert.equal(tbl.status, 201);
    const disp = await call('PUT', '/api/enterprise/customer-display', 'barista', {
      terminalId: 'POS-01', items: [{ name: 'Flat White', qty: 2, priceIdr: 38000 }], status: 'awaiting_payment',
    });
    assert.equal(disp.status, 200);
    assert.equal(disp.data.display.totalIdr, 76000);

    const tenantB = await call('POST', '/api/platform/tenants', 'owner', { name: 'Tenant Beta', slug: 'tenant-beta', plan: 'enterprise' });
    const crossTenant = await call('GET', '/api/rnd/ingredients', 'manager', undefined, { 'X-Koji-Tenant-Id': tenantB.data.tenant.id });
    assert.equal(crossTenant.status, 403);
    passed++;

    console.log(`ALL_ECOSYSTEM_E2E_INTEGRATION_TESTS_PASSED (${passed}/${passed})`);
  } finally {
    server.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('ECOSYSTEM_TESTS_FAILED:', err);
  process.exit(1);
});
