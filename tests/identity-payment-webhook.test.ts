import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import { isSessionRevoked, migrateStaffAccountsToSaasDb } from '../server/identityStore';
import { KOJI_FLAGSHIP_TENANT_ID } from '../server/saasDb';
import { mountSaasPlatform } from '../server/saasRoutes';
import type { ResolvedStaffCaller } from '../server/staffAuth';

const mk = (email: string, role: any): ResolvedStaffCaller => ({
  email, role, authSource: 'bearer',
  account: { id: email, name: email, phone: '', email, authMethod: 'email', requestedRole: role, role, area: 'all', status: 'approved', active: true, createdAt: 1, updatedAt: 1 },
});

const TOKENS: Record<string, ResolvedStaffCaller> = {
  platform: mk('rawintegrate@gmail.com', 'owner'),
  a_owner: mk('owner@idtest.test', 'owner'),
  b_owner: mk('owner@other.test', 'owner'),
};

async function call(base: string, method: string, p: string, o?: { token?: string; tenantId?: string; headers?: Record<string, string>; body?: unknown }) {
  const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest', ...(o?.headers || {}) };
  if (o?.token) headers.Authorization = `Bearer ${o.token}`;
  if (o?.tenantId) headers['X-Tenant-Id'] = o.tenantId;
  if (o?.body !== undefined) headers['Content-Type'] = 'application/json';
  const r = await fetch(base + p, { method, headers, body: o?.body !== undefined ? JSON.stringify(o.body) : undefined });
  const text = await r.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: r.status, json };
}

describe('Multi-tenant Identity, Invitations, Password Reset, Session Revocation & Signed Payment Webhooks', () => {
  let tmp = '';
  let base = '';
  let server: http.Server;
  let mounted: ReturnType<typeof mountSaasPlatform>;
  let tenantAId = '';
  let tenantBId = '';
  let branchA1 = '';
  let orderNumber = '';

  before(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'koji-id-pay-'));
    const dataDir = path.join(tmp, 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'staff-accounts.json'), JSON.stringify([
      { id: 'st_legacy_1', email: 'barista.legacy@koji.test', name: 'Legacy Barista', role: 'barista', status: 'approved', active: true, passwordHash: 'scrypt$abc$def' },
    ]));

    process.env.MIDTRANS_SERVER_KEY = 'test-midtrans-server-key';
    process.env.XENDIT_CALLBACK_TOKEN = 'test-xendit-callback-token';

    const app = express();
    app.use(express.json());
    mounted = mountSaasPlatform(
      app,
      tmp,
      async (req) => TOKENS[String(req.headers.authorization || '').replace(/^Bearer\s+/i, '')] || null,
      () => true,
      { dbPath: path.join(tmp, 'saas.sqlite') }
    );
    server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${(server.address() as any).port}`;

    const tA = await call(base, 'POST', '/api/super-admin/tenants', {
      token: 'platform',
      body: { name: 'ID Tenant A', slug: 'id-tenant-a', ownerEmail: 'owner@idtest.test', templateId: 'cafe' },
    });
    tenantAId = tA.json.tenant.id;
    branchA1 = tA.json.primaryBranchId;

    const tB = await call(base, 'POST', '/api/super-admin/tenants', {
      token: 'platform',
      body: { name: 'ID Tenant B', slug: 'id-tenant-b', ownerEmail: 'owner@other.test', templateId: 'cafe' },
    });
    tenantBId = tB.json.tenant.id;

    // Create active product and order for webhook test
    const prd = await call(base, 'POST', '/api/commerce/products', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { title: 'Webhook Coffee', priceIdr: 50000, stockQty: 10, status: 'active' },
    });
    const ord = await call(base, 'POST', '/api/public/sites/id-tenant-a/checkout', {
      body: { customerName: 'Buyer', customerPhone: '0812345', fulfillmentType: 'pickup', items: [{ productId: prd.json.product.id, quantity: 1 }] },
    });
    orderNumber = ord.json.orderNumber;
    assert.equal(ord.json.paymentStatus, 'awaiting_payment');
  });

  after(async () => {
    delete process.env.MIDTRANS_SERVER_KEY;
    delete process.env.XENDIT_CALLBACK_TOKEN;
    await new Promise<void>((r) => server.close(() => r()));
    mounted.saasDb.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('migrates legacy staff-accounts.json into tenant_staff_accounts scoped to KOJI_FLAGSHIP_TENANT_ID', async () => {
    const res1 = await migrateStaffAccountsToSaasDb(mounted.saasDb, tmp, KOJI_FLAGSHIP_TENANT_ID);
    assert.equal(res1.migrated, 1);
    const res2 = await migrateStaffAccountsToSaasDb(mounted.saasDb, tmp, KOJI_FLAGSHIP_TENANT_ID);
    assert.equal(res2.migrated, 0);
    assert.equal(res2.skipped, 1);

    const row = mounted.saasDb.db.prepare(`SELECT tenant_id, role FROM tenant_staff_accounts WHERE email = ?`).get('barista.legacy@koji.test') as any;
    assert.equal(row.tenant_id, KOJI_FLAGSHIP_TENANT_ID);
    assert.equal(row.role, 'barista');
  });

  it('creates and accepts single-use staff invitation, enforces password reset and session revocation', async () => {
    // Reject cross-tenant branch in invitation
    const badInv = await call(base, 'POST', '/api/saas/invitations', {
      token: 'b_owner',
      tenantId: tenantBId,
      body: { email: 'newstaff@other.test', role: 'kasir', branchScope: 'restricted', branchIds: [branchA1] },
    });
    assert.equal(badInv.status, 403);

    // Valid invitation
    const inv = await call(base, 'POST', '/api/saas/invitations', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { email: 'cashier@idtest.test', name: 'Ayu Kasir', role: 'kasir', branchScope: 'restricted', branchIds: [branchA1] },
    });
    assert.equal(inv.status, 201);
    const token = inv.json.inviteTokenOnce;
    assert.ok(token.startsWith('inv_'));

    // Accept invitation
    const acc = await call(base, 'POST', '/api/saas/invitations/accept', {
      body: { token, password: 'StrongPassword123!' },
    });
    assert.equal(acc.status, 200);
    assert.equal(acc.json.tenantId, tenantAId);

    // Single-use: second accept fails
    const acc2 = await call(base, 'POST', '/api/saas/invitations/accept', {
      body: { token, password: 'StrongPassword123!' },
    });
    assert.equal(acc2.status, 400);

    // Password reset request + confirm revokes prior sessions
    const issuedBefore = Date.now() - 1000;
    const rstReq = await call(base, 'POST', '/api/staff-auth/reset-request', {
      body: { email: 'cashier@idtest.test' },
    });
    assert.equal(rstReq.status, 200);
    assert.ok(rstReq.json.devResetTokenOnce);

    const rstConf = await call(base, 'POST', '/api/staff-auth/reset-confirm', {
      body: { token: rstReq.json.devResetTokenOnce, newPassword: 'NewStrongPassword456!' },
    });
    assert.equal(rstConf.status, 200);
    assert.equal(rstConf.json.sessionsRevoked, true);
    assert.equal(isSessionRevoked(mounted.saasDb, 'cashier@idtest.test', issuedBefore), true);
  });

  it('verifies Midtrans SHA-512 webhook signature, rejects forged webhooks, and enforces idempotency', async () => {
    const grossAmount = '55500.00';
    const statusCode = '200';

    // Forged signature rejected
    const forged = await call(base, 'POST', '/api/webhooks/payments/midtrans', {
      body: {
        transaction_id: 'tx-forged-1',
        order_id: orderNumber,
        status_code: statusCode,
        gross_amount: grossAmount,
        transaction_status: 'settlement',
        signature_key: '0'.repeat(128),
      },
    });
    assert.equal(forged.status, 401);
    assert.equal(forged.json.code, 'WEBHOOK_SIGNATURE_INVALID');

    // Valid Midtrans SHA-512 signature settles order
    const sig = crypto
      .createHash('sha512')
      .update(`${orderNumber}${statusCode}${grossAmount}${process.env.MIDTRANS_SERVER_KEY}`)
      .digest('hex');

    const ok = await call(base, 'POST', '/api/webhooks/payments/midtrans', {
      body: {
        transaction_id: 'tx-valid-1',
        order_id: orderNumber,
        status_code: statusCode,
        gross_amount: grossAmount,
        transaction_status: 'settlement',
        signature_key: sig,
      },
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.outcomeType, 'order_paid');

    // Verify order is now paid in DB
    const ordRow = mounted.saasDb.db.prepare(`SELECT payment_status, payment_ref FROM commerce_orders WHERE order_number = ?`).get(orderNumber) as any;
    assert.equal(ordRow.payment_status, 'paid');
    assert.equal(ordRow.payment_ref, 'tx-valid-1');

    // Duplicate webhook is idempotent
    const dup = await call(base, 'POST', '/api/webhooks/payments/midtrans', {
      body: {
        transaction_id: 'tx-valid-1',
        order_id: orderNumber,
        status_code: statusCode,
        gross_amount: grossAmount,
        transaction_status: 'settlement',
        signature_key: sig,
      },
    });
    assert.equal(dup.status, 200);
    assert.equal(dup.json.duplicate, true);
  });

  it('verifies Xendit callback token and rejects invalid token', async () => {
    const bad = await call(base, 'POST', '/api/webhooks/payments/xendit', {
      headers: { 'x-callback-token': 'wrong-token' },
      body: { id: 'xen-1', external_id: orderNumber, status: 'PAID' },
    });
    assert.equal(bad.status, 401);

    const ok = await call(base, 'POST', '/api/webhooks/payments/xendit', {
      headers: { 'x-callback-token': 'test-xendit-callback-token' },
      body: { id: 'xen-1', external_id: 'NON_EXISTENT_INV', status: 'PAID' },
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.outcomeType, 'ignored');
  });

  it('allows self-serve client registration via POST /api/public/tenants/register with reserved slug & duplicate guards', async () => {
    const reserved = await call(base, 'POST', '/api/public/tenants/register', {
      body: {
        businessName: 'Fake Koji',
        slug: 'koji-space',
        ownerName: 'Spoofer',
        ownerEmail: 'spoof@example.test',
        password: 'password123',
      },
    });
    assert.equal(reserved.status, 400);

    const created = await call(base, 'POST', '/api/public/tenants/register', {
      body: {
        businessName: 'Marwa Coffee & Bistro',
        slug: 'marwa-bistro',
        ownerName: 'Marwa Vogue',
        ownerEmail: 'marwa@marwabistro.test',
        password: 'securePassword123!',
        businessType: 'cafe',
        templateId: 'cafe',
        planCode: 'growth',
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.json.ok, true);
    assert.equal(created.json.tenant.slug, 'marwa-bistro');
    assert.equal(created.json.tenant.websiteType, 'standard_builder');

    const dupSlug = await call(base, 'POST', '/api/public/tenants/register', {
      body: {
        businessName: 'Another Marwa',
        slug: 'marwa-bistro',
        ownerName: 'Other',
        ownerEmail: 'other@marwabistro.test',
        password: 'securePassword123!',
      },
    });
    assert.equal(dupSlug.status, 409);

    // Verify staff account with scrypt password hash & default Chart of Accounts were provisioned
    const stf = mounted.saasDb.db
      .prepare(`SELECT role, status, password_hash FROM tenant_staff_accounts WHERE lower(email) = 'marwa@marwabistro.test'`)
      .get() as any;
    assert.equal(stf?.role, 'owner');
    assert.equal(stf?.status, 'approved');
    assert.ok(String(stf?.password_hash || '').startsWith('scrypt$'));

    const coaCount = mounted.saasDb.db
      .prepare(`SELECT count(*) AS c FROM finance_accounts WHERE tenant_id = ?`)
      .get(created.json.tenant.id) as { c: number };
    assert.ok(coaCount.c >= 5);
  });
});
