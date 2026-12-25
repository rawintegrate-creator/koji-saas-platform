import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import { registerBackofficeStoreRoutes } from '../server/backofficeStore';
import { registerChatStoreRoutes } from '../server/chatStore';
import { registerErpStoreRoutes } from '../server/erpStore';
import { registerKnowledgeStoreRoutes } from '../server/knowledgeStore';
import {
  migrateLegacyJsonFilesToTenant,
  rollbackLegacyMigration,
  runWithTenantContext,
} from '../server/legacyTenantDb';
import { broadcastLiveEvent, closeAllLiveClients, registerLiveStreamRoute } from '../server/liveHub';
import { registerMemberStoreRoutes } from '../server/memberStore';
import { createNotificationStore } from '../server/notificationsStore';
import { registerOpsStoreRoutes } from '../server/opsStore';
import { KOJI_FLAGSHIP_TENANT_ID } from '../server/saasDb';
import { mountSaasPlatform } from '../server/saasRoutes';
import type { ResolvedStaffCaller } from '../server/staffAuth';

const TOKENS: Record<string, ResolvedStaffCaller> = {
  platform_owner: {
    email: 'rawintegrate@gmail.com',
    role: 'owner',
    authSource: 'bearer',
    account: {
      id: 'acc_plat', name: 'RAW DIGITAL TECH Super Admin', phone: '', email: 'rawintegrate@gmail.com',
      authMethod: 'email', requestedRole: 'owner', role: 'owner', area: 'hq',
      status: 'approved', active: true, createdAt: Date.now(), updatedAt: Date.now(),
    },
  },
  koji_owner: {
    email: 'kojispace@gmail.com',
    role: 'owner',
    authSource: 'bearer',
    account: {
      id: 'acc_koji', name: 'Owner KOJI SPACE', phone: '', email: 'kojispace@gmail.com',
      authMethod: 'email', requestedRole: 'owner', role: 'owner', area: 'hq',
      status: 'approved', active: true, createdAt: Date.now(), updatedAt: Date.now(),
    },
  },
  tenant_a_owner: {
    email: 'owner@tenanta.test',
    role: 'owner',
    authSource: 'bearer',
    account: {
      id: 'acc_ta', name: 'Tenant A Owner', phone: '', email: 'owner@tenanta.test',
      authMethod: 'email', requestedRole: 'owner', role: 'owner', area: 'all',
      status: 'approved', active: true, createdAt: Date.now(), updatedAt: Date.now(),
    },
  },
  tenant_b_owner: {
    email: 'owner@tenantb.test',
    role: 'owner',
    authSource: 'bearer',
    account: {
      id: 'acc_tb', name: 'Tenant B Owner', phone: '', email: 'owner@tenantb.test',
      authMethod: 'email', requestedRole: 'owner', role: 'owner', area: 'all',
      status: 'approved', active: true, createdAt: Date.now(), updatedAt: Date.now(),
    },
  },
  tenant_a_restricted: {
    email: 'staff1@tenanta.test',
    role: 'kasir',
    authSource: 'bearer',
    account: {
      id: 'acc_s1', name: 'Branch 1 Kasir', phone: '', email: 'staff1@tenanta.test',
      authMethod: 'email', requestedRole: 'kasir', role: 'kasir', area: 'bar',
      status: 'approved', active: true, createdAt: Date.now(), updatedAt: Date.now(),
    },
  },
};

async function reqJson(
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
  return { status: res.status, json };
}

describe('Legacy Backend Multi-Tenant Migration (all 6 stores + rollback)', () => {
  let tmpDir = '';
  let baseUrl = '';
  let server: http.Server;
  let mounted: ReturnType<typeof mountSaasPlatform>;
  let tenantAId = '';
  let tenantABranch1 = '';
  let tenantABranch2 = '';
  let tenantBId = '';

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'koji-legacy-mig-'));
    const dataDir = path.join(tmpDir, 'data');
    fs.mkdirSync(dataDir, { recursive: true });

    // Seed realistic legacy JSON files representing existing KOJI SPACE data
    fs.writeFileSync(path.join(dataDir, 'ops-orders.json'), JSON.stringify([
      {
        id: 'legacy-ord-1',
        orderNumber: 'KJ-LEGACY-001',
        userId: 'cust_1',
        customerName: 'Budi Legacy',
        customerPhone: '0811111111',
        orderType: 'Dine In',
        orderChannel: 'POS',
        tableOrAddress: 'Meja 1',
        notes: '',
        items: [{ productId: 'p1', name: 'Kopi Susu', price: 25000, qty: 2 }],
        subtotal: 50000,
        discount: 0,
        total: 50000,
        paymentMethod: 'Cash',
        paymentStatus: 'paid',
        paymentRef: '',
        memberId: '',
        status: 'completed',
        posConfirmed: true,
        createdAt: Date.now() - 10000,
        updatedAt: Date.now() - 10000,
      },
    ]));
    fs.writeFileSync(path.join(dataDir, 'members.json'), JSON.stringify([
      { id: 'mem-leg-1', memberCode: 'KJ-M1', name: 'Siti Legacy', phoneDigits: '0812222222', points: 45 },
    ]));
    fs.writeFileSync(path.join(dataDir, 'backoffice-state.json'), JSON.stringify({
      warehouseItems: [{ id: 'wh-leg-1', name: 'Espresso Beans', stock: 12, unit: 'kg' }],
    }));
    fs.writeFileSync(path.join(dataDir, 'erp-state.json'), JSON.stringify({
      suppliers: [{ id: 'sup-leg-1', name: 'Roaster Malang' }],
    }));
    fs.writeFileSync(path.join(dataDir, 'chat-messages.json'), JSON.stringify({
      'legacy-ord-1': [{ id: 'c1', senderRole: 'customer', senderName: 'Budi', text: 'Halo legacy', createdAt: Date.now() }],
    }));
    fs.writeFileSync(path.join(dataDir, 'knowledge-articles.json'), JSON.stringify([
      { id: 'kb-leg-1', title: 'Legacy SOP', content: 'Keep fresh', category: 'SOP', audience: 'staff', enabled: true },
    ]));
    // Global staff accounts (must NOT leak to Tenant B backup!)
    fs.writeFileSync(path.join(dataDir, 'staff-accounts.json'), JSON.stringify([
      { id: 'st-1', email: 'secret-flagship-owner@koji.local', passwordHash: 'scrypt$secret' },
    ]));

    const app = express();
    app.use(express.json());
    const resolveCaller = async (req: express.Request) => {
      const key = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
      return TOKENS[key] || null;
    };
    const verifyCsrf = () => true;

    mounted = mountSaasPlatform(app, tmpDir, resolveCaller, verifyCsrf, {
      dbPath: path.join(tmpDir, 'saas.sqlite'),
    });
    registerLiveStreamRoute(app, mounted.resolveStreamScope);
    const notif = createNotificationStore(tmpDir, resolveCaller, verifyCsrf);
    registerOpsStoreRoutes(app, tmpDir, resolveCaller, verifyCsrf);
    registerMemberStoreRoutes(app, tmpDir, resolveCaller, verifyCsrf);
    registerBackofficeStoreRoutes(app, tmpDir, resolveCaller, verifyCsrf);
    registerErpStoreRoutes(app, tmpDir, resolveCaller, verifyCsrf);
    registerChatStoreRoutes(app, tmpDir, resolveCaller, verifyCsrf, notif);
    registerKnowledgeStoreRoutes(app, tmpDir, resolveCaller, verifyCsrf);

    server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;

    // Provision Tenant A & Tenant B
    const tA = await reqJson(baseUrl, 'POST', '/api/super-admin/tenants', {
      token: 'platform_owner',
      body: { name: 'Tenant A Cafe', slug: 'tenant-a', ownerEmail: 'owner@tenanta.test', templateId: 'cafe', planCode: 'growth' },
    });
    tenantAId = tA.json.tenant.id;
    tenantABranch1 = tA.json.primaryBranchId;

    const br2 = await reqJson(baseUrl, 'POST', '/api/saas/branches', {
      token: 'tenant_a_owner',
      tenantId: tenantAId,
      body: { name: 'Tenant A Branch 2', code: 'TA-BR2' },
    });
    tenantABranch2 = br2.json.branch.id;

    await reqJson(baseUrl, 'POST', '/api/saas/members', {
      token: 'tenant_a_owner',
      tenantId: tenantAId,
      body: { email: 'staff1@tenanta.test', role: 'kasir', branchScope: 'restricted', branchIds: [tenantABranch1] },
    });

    const tB = await reqJson(baseUrl, 'POST', '/api/super-admin/tenants', {
      token: 'platform_owner',
      body: { name: 'Tenant B Bistro', slug: 'tenant-b', ownerEmail: 'owner@tenantb.test', templateId: 'restaurant' },
    });
    tenantBId = tB.json.tenant.id;
  });

  after(async () => {
    closeAllLiveClients();
    await new Promise<void>((r) => server.close(() => r()));
    mounted.saasDb.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('performs dry-run, real migration with backup & checksums, idempotent re-run, and atomic rollback', async () => {
    // Dry run must NOT persist docs
    const dry = await migrateLegacyJsonFilesToTenant(mounted.saasDb, tmpDir, KOJI_FLAGSHIP_TENANT_ID, { dryRun: true });
    assert.equal(dry.status, 'dry_run');
    assert.ok(dry.migratedKeys.includes('ops-orders'));
    assert.equal(mounted.legacyTenantDb.listKeys(KOJI_FLAGSHIP_TENANT_ID).length, 0);

    // Real migration creates backup + migrates all 6 store files
    const run1 = await migrateLegacyJsonFilesToTenant(mounted.saasDb, tmpDir, KOJI_FLAGSHIP_TENANT_ID);
    assert.equal(run1.status, 'completed');
    assert.ok(fs.existsSync(run1.backupDir), 'Backup directory must exist');
    assert.ok(run1.checksums['ops-orders'].length === 64);
    assert.ok(run1.migratedKeys.includes('ops-orders'));
    assert.ok(run1.migratedKeys.includes('members'));
    assert.ok(run1.migratedKeys.includes('backoffice-state'));
    assert.ok(run1.migratedKeys.includes('erp-state'));
    assert.ok(run1.migratedKeys.includes('chat-messages'));
    assert.ok(run1.migratedKeys.includes('knowledge-articles'));

    // Re-run is idempotent (skips already migrated keys)
    const run2 = await migrateLegacyJsonFilesToTenant(mounted.saasDb, tmpDir, KOJI_FLAGSHIP_TENANT_ID);
    assert.equal(run2.migratedKeys.length, 0);
    assert.ok(run2.skippedKeys.includes('ops-orders'));

    // Rollback atomically removes migrated keys
    const rb = rollbackLegacyMigration(mounted.saasDb, run1.migrationId);
    assert.equal(rb.ok, true);
    assert.ok(rb.deletedKeys.includes('ops-orders'));
    assert.equal(mounted.legacyTenantDb.listKeys(KOJI_FLAGSHIP_TENANT_ID).length, 0);

    // Re-migrate for subsequent isolation tests
    const run3 = await migrateLegacyJsonFilesToTenant(mounted.saasDb, tmpDir, KOJI_FLAGSHIP_TENANT_ID);
    assert.ok(run3.migratedKeys.includes('ops-orders'));
  });

  it('fails closed when readScopedDoc/writeScopedDoc called outside verified tenant context', () => {
    assert.throws(() => mounted.legacyTenantDb.readScopedDoc('ops-orders', []), /TENANT_CONTEXT_MISSING/);
    assert.throws(() => mounted.legacyTenantDb.writeScopedDoc('ops-orders', []), /TENANT_CONTEXT_MISSING/);
  });

  it('isolates opsStore orders between KOJI SPACE, Tenant A, and Tenant B', async () => {
    // KOJI SPACE sees its migrated legacy order
    const kojiOrders = await reqJson(baseUrl, 'GET', '/api/ops/orders', {
      token: 'koji_owner',
      tenantId: KOJI_FLAGSHIP_TENANT_ID,
    });
    assert.equal(kojiOrders.status, 200);
    assert.equal(kojiOrders.json.orders.some((o: any) => o.id === 'legacy-ord-1'), true);

    // Tenant A sees ZERO KOJI SPACE legacy orders!
    const aOrdersBefore = await reqJson(baseUrl, 'GET', '/api/ops/orders', {
      token: 'tenant_a_owner',
      tenantId: tenantAId,
    });
    assert.equal(aOrdersBefore.status, 200);
    assert.equal(aOrdersBefore.json.orders.length, 0);

    // Tenant A creates its own order
    const createA = await reqJson(baseUrl, 'POST', '/api/ops/orders', {
      token: 'tenant_a_owner',
      tenantId: tenantAId,
      body: {
        customerName: 'Alpha Guest',
        customerPhone: '0819999999',
        orderType: 'Dine In',
        orderChannel: 'POS',
        items: [{ productId: 'pA', name: 'Alpha Latte', price: 30000, qty: 1 }],
        paymentMethod: 'Cash',
        posConfirmed: true,
      },
    });
    assert.equal(createA.status, 201);
    const aOrderId = createA.json.order.id;

    // Tenant B sees ZERO orders (neither KOJI SPACE nor Tenant A!)
    const bOrders = await reqJson(baseUrl, 'GET', '/api/ops/orders', {
      token: 'tenant_b_owner',
      tenantId: tenantBId,
    });
    assert.equal(bOrders.status, 200);
    assert.equal(bOrders.json.orders.length, 0);

    // Tenant B CANNOT delete Tenant A's order
    const delCross = await reqJson(baseUrl, 'DELETE', `/api/ops/orders/${aOrderId}`, {
      token: 'tenant_b_owner',
      tenantId: tenantBId,
    });
    assert.equal(delCross.status, 404);
  });

  it('isolates backofficeStore, erpStore, memberStore, chatStore, and knowledgeStore across tenants', async () => {
    // backofficeStore
    const kojiBo = await reqJson(baseUrl, 'GET', '/api/backoffice/state', {
      token: 'koji_owner',
      tenantId: KOJI_FLAGSHIP_TENANT_ID,
    });
    assert.equal(kojiBo.status, 200);
    assert.equal(kojiBo.json.state.warehouseItems[0].id, 'wh-leg-1');

    const bBo = await reqJson(baseUrl, 'GET', '/api/backoffice/state', {
      token: 'tenant_b_owner',
      tenantId: tenantBId,
    });
    assert.equal(bBo.status, 200);
    assert.equal((bBo.json.state.warehouseItems || []).length, 0);

    // Backup export for Tenant B MUST NOT contain KOJI SPACE data or global staffDirectory emails
    const bBackup = await reqJson(baseUrl, 'GET', '/api/backoffice/backup/export', {
      token: 'tenant_b_owner',
      tenantId: tenantBId,
    });
    assert.equal(bBackup.status, 200);
    assert.equal(bBackup.json.data.opsOrders.length, 0);
    assert.equal(bBackup.json.data.members.length, 0);
    assert.equal(bBackup.json.data.staffDirectory.length, 0);

    // erpStore
    const bErp = await reqJson(baseUrl, 'GET', '/api/erp/state', {
      token: 'tenant_b_owner',
      tenantId: tenantBId,
    });
    assert.equal(bErp.status, 200);
    assert.equal(JSON.stringify(bErp.json).includes('Roaster Malang'), false);

    // chatStore (KOJI SPACE sees its migrated chat; Tenant B gets 0 messages / null orderStatus)
    const kojiChat = await reqJson(baseUrl, 'GET', '/api/chat/legacy-ord-1/messages', {
      token: 'koji_owner',
      tenantId: KOJI_FLAGSHIP_TENANT_ID,
    });
    assert.equal(kojiChat.status, 200);
    assert.equal(kojiChat.json.messages[0].text, 'Halo legacy');

    const bChat = await reqJson(baseUrl, 'GET', '/api/chat/legacy-ord-1/messages', {
      token: 'tenant_b_owner',
      tenantId: tenantBId,
    });
    assert.equal(bChat.status, 200);
    assert.equal(bChat.json.orderStatus, null);
    assert.equal(bChat.json.messages.length, 0);
    assert.equal(JSON.stringify(bChat.json).includes('Halo legacy'), false);

    // memberStore
    const bMembers = await reqJson(baseUrl, 'GET', '/api/members', {
      token: 'tenant_b_owner',
      tenantId: tenantBId,
    });
    assert.equal(bMembers.status, 200);
    assert.equal(JSON.stringify(bMembers.json).includes('Siti Legacy'), false);

    // knowledgeStore
    const bKb = await reqJson(baseUrl, 'GET', '/api/knowledge/articles', {
      token: 'tenant_b_owner',
      tenantId: tenantBId,
    });
    assert.equal(bKb.status, 200);
    assert.equal(JSON.stringify(bKb.json).includes('Legacy SOP'), false);
  });

  it('rejects unauthenticated tenantId spoofing and unauthorized branch access on legacy routes', async () => {
    const unauthSpoof = await reqJson(baseUrl, 'GET', '/api/backoffice/public-config', {
      tenantId: tenantBId,
    });
    assert.equal(unauthSpoof.status, 403);
    assert.equal(unauthSpoof.json.code, 'TENANT_ACCESS_DENIED');

    // Cross-tenant spoof by authenticated Tenant A owner
    const spoof = await reqJson(baseUrl, 'GET', '/api/ops/orders', {
      token: 'tenant_a_owner',
      tenantId: tenantBId,
    });
    assert.equal(spoof.status, 403);

    // Branch-restricted staff allowed on Branch 1, denied on Branch 2
    const okBr = await reqJson(baseUrl, 'GET', '/api/ops/orders', {
      token: 'tenant_a_restricted',
      tenantId: tenantAId,
      branchId: tenantABranch1,
    });
    assert.equal(okBr.status, 200);

    const badBr = await reqJson(baseUrl, 'GET', '/api/ops/orders', {
      token: 'tenant_a_restricted',
      tenantId: tenantAId,
      branchId: tenantABranch2,
    });
    assert.equal(badBr.status, 403);
    assert.equal(badBr.json.code, 'BRANCH_ACCESS_DENIED');
  });

  it('automatically isolates legacy SSE broadcasts via ALS tenant context', async () => {
    const streamA: string[] = [];
    const streamB: string[] = [];
    const cA = new AbortController();
    const cB = new AbortController();

    const sub = async (token: string, tenantId: string, out: string[], signal: AbortSignal) => {
      const r = await fetch(`${baseUrl}/api/live/events`, {
        headers: { Authorization: `Bearer ${token}`, 'X-Tenant-Id': tenantId },
        signal,
      });
      const reader = r.body!.getReader();
      const dec = new TextDecoder();
      void (async () => {
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            out.push(dec.decode(value));
          }
        } catch {
          // aborted
        }
      })();
    };

    await sub('tenant_a_owner', tenantAId, streamA, cA.signal);
    await sub('tenant_b_owner', tenantBId, streamB, cB.signal);
    await new Promise((r) => setTimeout(r, 100));

    // Broadcast WITHOUT passing tenantId explicitly — ALS automatically scopes it to Tenant A!
    runWithTenantContext(
      { tenantId: tenantAId, tenantSlug: 'tenant-a', branchId: null, actorEmail: 'owner@tenanta.test', actorType: 'tenant', access: null },
      () => {
        broadcastLiveEvent('orders:updated', { orderId: 'ALS_TENANT_A_ONLY' });
      }
    );
    await new Promise((r) => setTimeout(r, 150));
    cA.abort();
    cB.abort();

    assert.match(streamA.join(''), /ALS_TENANT_A_ONLY/);
    assert.doesNotMatch(streamB.join(''), /ALS_TENANT_A_ONLY/);
  });
});
