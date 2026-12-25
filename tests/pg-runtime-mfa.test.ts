import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createSaasDatabase } from '../server/saasDb';
import { createTenantContextResolver } from '../server/tenantContext';
import {
  base32Decode,
  base32Encode,
  createPlatformMfaLoginHook,
  generateTotpCode,
  registerTotpMfaRoutes,
  verifyTotpCode,
} from '../server/totpMfa';
import { createAsyncSqliteDb, toPostgresPlaceholders } from '../server/asyncDb';
import { computeBackoffMs, createOutboxWorker } from '../server/outboxWorker';
import { emitOutboxEvent } from '../server/transactionHub';
import { createS3StorageAdapter, resolveS3ConfigFromEnv } from '../server/s3StorageAdapter';
import { resolveDbProviderConfig } from '../server/pgRuntime';

async function startServer(app: express.Express): Promise<{ url: string; close: () => Promise<void> }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  return {
    url: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

test('TOTP RFC 6238 base32 & verify helpers', () => {
  const raw = Buffer.from('12345678901234567890', 'utf8');
  const b32 = base32Encode(raw);
  assert.equal(base32Decode(b32).toString('utf8'), '12345678901234567890');
  const ts = 1_700_000_000_000;
  const code = generateTotpCode(b32, ts);
  assert.match(code, /^\d{6}$/);
  assert.equal(verifyTotpCode(b32, code, 1, ts), true);
  assert.equal(verifyTotpCode(b32, code, 0, ts + 60_000), false);
  assert.equal(verifyTotpCode(b32, 'abcdef', 1, ts), false);
});

test('TOTP MFA routes: enroll, verify, single-use recovery code, disable', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'koji-mfa-test-'));
  const saasDb = createSaasDatabase(tmpDir, path.join(tmpDir, 'koji.db'));
  const app = express();
  app.use(express.json());

  const ctx = createTenantContextResolver(
    saasDb.db,
    async (req) => {
      const email = String(req.headers['x-test-email'] || '').trim();
      if (!email) return null;
      return { email, role: 'owner', name: 'Tester', sessionId: 'sess_1' } as never;
    },
    () => true
  );
  registerTotpMfaRoutes(app, saasDb, ctx);
  const { url, close } = await startServer(app);
  const headers = { 'content-type': 'application/json', 'x-test-email': 'owner@koji.local' };

  try {
    // 1. Unauthenticated blocked
    const unauth = await fetch(`${url}/api/saas/mfa/status`);
    assert.equal(unauth.status, 401);

    // 2. Enroll
    const enrollRes = await fetch(`${url}/api/saas/mfa/enroll`, { method: 'POST', headers });
    assert.equal(enrollRes.status, 201);
    const enrolled = (await enrollRes.json()) as { secret: string; otpauthUri: string; recoveryCodesOnce: string[] };
    assert.ok(enrolled.otpauthUri.startsWith('otpauth://totp/KOJI:'));
    assert.equal(enrolled.recoveryCodesOnce.length, 8);

    // 3. Invalid code rejected
    const badRes = await fetch(`${url}/api/saas/mfa/verify`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ code: '000000' }),
    });
    assert.equal(badRes.status, 401);

    // 4. Valid TOTP verifies & enables MFA
    const validCode = generateTotpCode(enrolled.secret);
    const okRes = await fetch(`${url}/api/saas/mfa/verify`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ code: validCode }),
    });
    assert.equal(okRes.status, 200);
    const okBody = (await okRes.json()) as { ok: boolean; enabled: boolean; method: string };
    assert.equal(okBody.enabled, true);
    assert.equal(okBody.method, 'totp');

    // 5. Recovery code works ONCE and is consumed
    const rec = enrolled.recoveryCodesOnce[0];
    const recRes1 = await fetch(`${url}/api/saas/mfa/verify`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ code: rec }),
    });
    assert.equal(recRes1.status, 200);
    const recBody1 = (await recRes1.json()) as { method: string; recoveryCodesRemaining: number };
    assert.equal(recBody1.method, 'recovery_code');
    assert.equal(recBody1.recoveryCodesRemaining, 7);

    const recRes2 = await fetch(`${url}/api/saas/mfa/verify`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ code: rec }),
    });
    assert.equal(recRes2.status, 401);

    // 6. Disable requires valid TOTP
    const badDis = await fetch(`${url}/api/saas/mfa/disable`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ code: '999999' }),
    });
    assert.equal(badDis.status, 401);
    const okDis = await fetch(`${url}/api/saas/mfa/disable`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ code: generateTotpCode(enrolled.secret) }),
    });
    assert.equal(okDis.status, 200);
  } finally {
    await close();
    saasDb.db.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('Outbox worker computes exponential backoff and processes events idempotently', async () => {
  assert.equal(computeBackoffMs(1, 2000), 2000);
  assert.equal(computeBackoffMs(2, 2000), 4000);
  assert.equal(computeBackoffMs(3, 2000), 8000);
  assert.equal(computeBackoffMs(20, 2000), 300_000);

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'koji-outbox-test-'));
  const saasDb = createSaasDatabase(tmpDir, path.join(tmpDir, 'koji.db'));
  try {
    emitOutboxEvent(saasDb, {
      tenantId: 'tenant_koji_space',
      branchId: 'branch_koji_griya_shanta',
      aggregateId: 'ord_worker_1',
      eventType: 'payment.pending',
      payload: { orderId: 'ord_worker_1', amount: 15000 },
      idempotencyKey: 'worker_test_idem_1',
    });

    const worker = createOutboxWorker(saasDb, { intervalMs: 60_000, batchSize: 10 });
    const run1 = worker.runOnce();
    assert.equal(run1.processed, 1);
    assert.equal(run1.delivered, 1);
    const run2 = worker.runOnce();
    assert.equal(run2.processed, 0);
    const metrics = worker.getMetrics();
    assert.equal(metrics.cycles, 2);
    assert.equal(metrics.delivered, 1);
  } finally {
    saasDb.db.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('S3/R2 adapter & DB provider config helpers fail safely without env credentials', async () => {
  const prevBucket = process.env.S3_BUCKET;
  delete process.env.S3_BUCKET;
  assert.equal(resolveS3ConfigFromEnv(), null);
  if (prevBucket !== undefined) process.env.S3_BUCKET = prevBucket;

  const adapter = createS3StorageAdapter({
    bucket: 'koji-test',
    region: 'auto',
    accessKeyId: 'test-key',
    secretAccessKey: 'test-secret',
    endpoint: 'https://r2.example.invalid',
  });
  assert.equal(adapter.name, 's3');

  const cfg = resolveDbProviderConfig();
  assert.equal(cfg.provider === 'sqlite' || cfg.provider === 'postgres', true);
});

test('asyncDb placeholder conversion, no silent PG fallback & SQLite transaction rollback', async () => {
  assert.equal(
    toPostgresPlaceholders("SELECT * FROM t WHERE a = ? AND b = 'what?' AND c = ?"),
    "SELECT * FROM t WHERE a = $1 AND b = 'what?' AND c = $2"
  );

  const prevEnv = process.env.NODE_ENV;
  const prevProv = process.env.DB_PROVIDER;
  const prevUrl = process.env.DATABASE_URL;
  process.env.NODE_ENV = 'production';
  process.env.DB_PROVIDER = 'postgres';
  delete process.env.DATABASE_URL;
  assert.throws(() => resolveDbProviderConfig(), /DATABASE_URL is required/);
  process.env.NODE_ENV = prevEnv;
  if (prevProv === undefined) delete process.env.DB_PROVIDER;
  else process.env.DB_PROVIDER = prevProv;
  if (prevUrl === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = prevUrl;

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'koji-asyncdb-test-'));
  const saasDb = createSaasDatabase(tmpDir, path.join(tmpDir, 'koji.db'));
  try {
    const adb = createAsyncSqliteDb(saasDb.db);
    await adb.execute(`CREATE TABLE IF NOT EXISTS _tx_test (id TEXT PRIMARY KEY)`);
    await assert.rejects(
      () =>
        adb.withTransaction({ tenantId: null }, async (tx) => {
          await tx.execute(`INSERT INTO _tx_test (id) VALUES (?)`, ['rollback_1']);
          throw new Error('force rollback');
        }),
      /force rollback/
    );
    const row = await adb.queryOne(`SELECT id FROM _tx_test WHERE id = ?`, ['rollback_1']);
    assert.equal(row, null);
  } finally {
    saasDb.db.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('MFA login hook enforces platform_operator MFA, blocks replay & supports recovery rotation', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'koji-mfa-hook-test-'));
  const saasDb = createSaasDatabase(tmpDir, path.join(tmpDir, 'koji.db'));
  const prevEnforce = process.env.MFA_ENFORCE_PLATFORM_OPERATORS;
  process.env.MFA_ENFORCE_PLATFORM_OPERATORS = 'true';
  try {
    const now = Date.now();
    saasDb.db.prepare(
      `INSERT OR IGNORE INTO platform_users (id, email, name, platform_role, active, mfa_enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, 0, ?, ?)`
    ).run('pu_test_op', 'op@rawdigital.tech', 'Operator', 'super_admin', now, now);

    const hook = createPlatformMfaLoginHook(saasDb);
    // Unenrolled operator blocked when MFA_ENFORCE_PLATFORM_OPERATORS=true
    const unenrolled = hook('op@rawdigital.tech', '');
    assert.equal(unenrolled.ok, false);
    assert.equal(unenrolled.code, 'MFA_REQUIRED');

    // Enroll and enable via routes
    const app = express();
    app.use(express.json());
    const ctx = createTenantContextResolver(
      saasDb.db,
      async () => ({ email: 'op@rawdigital.tech', role: 'owner', name: 'Op', sessionId: 's_op' } as never),
      () => true
    );
    registerTotpMfaRoutes(app, saasDb, ctx);
    const { url, close } = await startServer(app);
    try {
      const enr = (await (await fetch(`${url}/api/saas/mfa/enroll`, { method: 'POST' })).json()) as {
        secret: string;
        recoveryCodesOnce: string[];
      };
      const t0 = Date.now();
      const code0 = generateTotpCode(enr.secret, t0);
      const ver = await fetch(`${url}/api/saas/mfa/verify`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: code0 }),
      });
      assert.equal(ver.status, 200);

      // Replaying the same 30s TOTP code MUST be blocked
      const replay = hook('op@rawdigital.tech', code0);
      assert.equal(replay.ok, false);
      assert.equal(replay.code, 'MFA_REPLAY');

      // Rotate recovery codes requires valid TOTP
      const rot = await fetch(`${url}/api/saas/mfa/recovery-codes/rotate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: code0 }),
      });
      assert.equal(rot.status, 200);
      const rotBody = (await rot.json()) as { recoveryCodesOnce: string[] };
      assert.equal(rotBody.recoveryCodesOnce.length, 8);
      assert.notDeepEqual(rotBody.recoveryCodesOnce, enr.recoveryCodesOnce);

      // New recovery code works once for login hook
      const recOk = hook('op@rawdigital.tech', rotBody.recoveryCodesOnce[0]);
      assert.equal(recOk.ok, true);
      assert.equal(recOk.method, 'recovery_code');
      const recReplay = hook('op@rawdigital.tech', rotBody.recoveryCodesOnce[0]);
      assert.equal(recReplay.ok, false);
    } finally {
      await close();
    }
  } finally {
    if (prevEnforce === undefined) delete process.env.MFA_ENFORCE_PLATFORM_OPERATORS;
    else process.env.MFA_ENFORCE_PLATFORM_OPERATORS = prevEnforce;
    saasDb.db.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
