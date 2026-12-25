import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import { mountSaasPlatform } from '../server/saasRoutes';
import type { ResolvedStaffCaller } from '../server/staffAuth';

const mk = (email: string, role: any): ResolvedStaffCaller => ({
  email, role, authSource: 'bearer',
  account: { id: email, name: email, phone: '', email, authMethod: 'email', requestedRole: role, role, area: 'all', status: 'approved', active: true, createdAt: 1, updatedAt: 1 },
});
const TOKENS: Record<string, ResolvedStaffCaller> = {
  platform: mk('rawintegrate@gmail.com', 'owner'),
  a_owner: mk('owner@fa.test', 'owner'),
  b_owner: mk('owner@fb.test', 'owner'),
  a_runner: mk('runner@fa.test', 'runner'),
};

// 1x1 PNG
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

async function call(base: string, method: string, p: string, o?: { token?: string; tenantId?: string; body?: unknown }) {
  const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
  if (o?.token) headers.Authorization = `Bearer ${o.token}`;
  if (o?.tenantId) headers['X-Tenant-Id'] = o.tenantId;
  if (o?.body !== undefined) headers['Content-Type'] = 'application/json';
  const r = await fetch(base + p, { method, headers, body: o?.body !== undefined ? JSON.stringify(o.body) : undefined });
  const buf = Buffer.from(await r.arrayBuffer());
  let json: any = null;
  try { json = JSON.parse(buf.toString()); } catch { /* binary */ }
  return { status: r.status, json, buf, headers: r.headers };
}

describe('Tenant-isolated file storage', () => {
  let tmp = ''; let base = ''; let server: http.Server; let m: ReturnType<typeof mountSaasPlatform>;
  let A = ''; let B = '';

  before(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'koji-files-'));
    const app = express(); app.use(express.json({ limit: '20mb' }));
    m = mountSaasPlatform(app, tmp, async (req) => TOKENS[String(req.headers.authorization || '').replace(/^Bearer\s+/i, '')] || null, () => true, { dbPath: path.join(tmp, 's.sqlite') });
    server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${(server.address() as any).port}`;
    A = (await call(base, 'POST', '/api/super-admin/tenants', { token: 'platform', body: { name: 'File A', slug: 'file-a', ownerEmail: 'owner@fa.test' } })).json.tenant.id;
    B = (await call(base, 'POST', '/api/super-admin/tenants', { token: 'platform', body: { name: 'File B', slug: 'file-b', ownerEmail: 'owner@fb.test' } })).json.tenant.id;
    await call(base, 'POST', '/api/saas/members', { token: 'a_owner', tenantId: A, body: { email: 'runner@fa.test', role: 'runner', branchScope: 'all' } });
  });
  after(async () => { await new Promise<void>((r) => server.close(() => r())); m.saasDb.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

  it('uploads into a tenant-prefixed key, tracks usage, serves public file with nosniff', async () => {
    const up = await call(base, 'POST', '/api/files', { token: 'a_owner', tenantId: A, body: { kind: 'product', dataUrl: PNG, name: '../../evil name.png' } });
    assert.equal(up.status, 201);
    assert.equal(up.json.url.startsWith(`/files/${A}/`), true);
    const row = m.saasDb.db.prepare('SELECT storage_key, original_name FROM tenant_files WHERE id = ?').get(up.json.id) as any;
    assert.equal(row.storage_key.startsWith(`tenants/${A}/product/`), true);
    assert.equal(row.original_name.includes('/'), false);
    const get = await call(base, 'GET', up.json.url);
    assert.equal(get.status, 200);
    assert.equal(get.headers.get('x-content-type-options'), 'nosniff');
    const usage = await call(base, 'GET', '/api/files/usage', { token: 'a_owner', tenantId: A });
    assert.ok(usage.json.usedBytes > 0);
    assert.equal(usage.json.s3.status, 'not_configured');
  });

  it('rejects spoofed content, disallowed types, bad kinds, oversize', async () => {
    const html = 'data:image/png;base64,' + Buffer.from('<html><script>alert(1)</script></html>').toString('base64');
    assert.equal((await call(base, 'POST', '/api/files', { token: 'a_owner', tenantId: A, body: { kind: 'product', dataUrl: html } })).json.code, 'FILE_CONTENT_MISMATCH');
    const svg = 'data:image/svg+xml;base64,' + Buffer.from('<svg/>').toString('base64');
    assert.equal((await call(base, 'POST', '/api/files', { token: 'a_owner', tenantId: A, body: { kind: 'product', dataUrl: svg } })).status, 415);
    assert.equal((await call(base, 'POST', '/api/files', { token: 'a_owner', tenantId: A, body: { kind: 'nope', dataUrl: PNG } })).status, 400);
    const big = 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(6 * 1024 * 1024)]).toString('base64');
    assert.equal((await call(base, 'POST', '/api/files', { token: 'a_owner', tenantId: A, body: { kind: 'branding', dataUrl: big } })).json.code, 'FILE_TOO_LARGE');
  });

  it('blocks cross-tenant upload, listing, delete, and URL-swapped access', async () => {
    assert.equal((await call(base, 'POST', '/api/files', { token: 'b_owner', tenantId: A, body: { kind: 'product', dataUrl: PNG } })).status, 403);
    const doc = await call(base, 'POST', '/api/files', { token: 'a_owner', tenantId: A, body: { kind: 'attendance', dataUrl: PNG } });
    assert.equal(doc.status, 201);
    const listB = await call(base, 'GET', '/api/files', { token: 'b_owner', tenantId: B });
    assert.equal(listB.json.files.length, 0);
    assert.equal((await call(base, 'DELETE', `/api/files/${doc.json.id}`, { token: 'b_owner', tenantId: B })).status, 404);
    // Tenant id in URL swapped to B must not resolve A's file
    assert.equal((await call(base, 'GET', `/files/${B}/${doc.json.id}`)).status, 404);
  });

  it('protects private files: anonymous 401, other tenant 403, member 200; role permissions enforced', async () => {
    const doc = await call(base, 'POST', '/api/files', { token: 'a_runner', tenantId: A, body: { kind: 'attendance', dataUrl: PNG } });
    assert.equal(doc.status, 201, 'any staff may upload attendance evidence');
    assert.equal((await call(base, 'GET', doc.json.url)).status, 401);
    assert.equal((await call(base, 'GET', doc.json.url, { token: 'b_owner' })).status, 403);
    const ok = await call(base, 'GET', doc.json.url, { token: 'a_owner' });
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get('cache-control'), 'private, no-store');
    // runner cannot upload product images or delete files
    assert.equal((await call(base, 'POST', '/api/files', { token: 'a_runner', tenantId: A, body: { kind: 'product', dataUrl: PNG } })).status, 403);
    assert.equal((await call(base, 'DELETE', `/api/files/${doc.json.id}`, { token: 'a_runner', tenantId: A })).status, 403);
  });

  it('deletes files (content removed, then 404) and writes audit events', async () => {
    const up = await call(base, 'POST', '/api/files', { token: 'a_owner', tenantId: A, body: { kind: 'website', dataUrl: PNG } });
    const key = (m.saasDb.db.prepare('SELECT storage_key FROM tenant_files WHERE id = ?').get(up.json.id) as any).storage_key;
    assert.equal(fs.existsSync(path.join(tmp, 'storage', key)), true);
    assert.equal((await call(base, 'DELETE', `/api/files/${up.json.id}`, { token: 'a_owner', tenantId: A })).status, 200);
    assert.equal(fs.existsSync(path.join(tmp, 'storage', key)), false);
    assert.equal((await call(base, 'GET', up.json.url)).status, 404);
    const aud = m.saasDb.db.prepare("SELECT COUNT(*) c FROM audit_events WHERE tenant_id = ? AND action IN ('file.uploaded','file.deleted')").get(A) as any;
    assert.ok(aud.c >= 2);
  });
});
