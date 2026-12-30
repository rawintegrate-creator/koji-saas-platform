import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'path';
import sharp from 'sharp';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  broadcastLiveEvent,
  closeAllLiveClients,
  getLiveClientCount,
  registerLiveStreamRoute,
} from './server/liveHub';
import {
  createGroupOrderStore,
  readJsonSafe,
  registerOpsStoreRoutes,
  writeJsonAtomic,
  type ServerGroupOrder,
} from './server/opsStore';
import { registerBackofficeStoreRoutes } from './server/backofficeStore';
import { registerErpStoreRoutes } from './server/erpStore';
import { registerChatStoreRoutes } from './server/chatStore';
import { registerKnowledgeStoreRoutes } from './server/knowledgeStore';
import { registerMemberStoreRoutes, resolveMemberTokenFromRequest } from './server/memberStore';
import { createNotificationStore } from './server/notificationsStore';
import { createStaffAuthModule } from './server/staffAuth';
import { registerPlatformRoutes } from './server/platform/platformRoutes';
import { registerEcosystemRoutes } from './server/platform/ecosystemRoutes';
import { registerEnterpriseDomainRoutes } from './server/platform/enterpriseDomainsRoutes';
import { registerBackofficeV3Routes } from './server/platform/backofficeV3Routes';
import { registerCommerceRoutes } from './server/commerce/commerceRoutes';
import { createTenantIsolationMiddleware, getActiveRequestTenantId } from './server/platform/tenantAsyncContext';
import { resolveHostRoute, resolvePublicTenantContext } from './server/platform/tenantResolver';
import { AuthorizationError } from './server/platform/tenantContext';
import { assertValidTenantId, deleteTenantAuthoritativeStore } from './server/db/pgDocumentStore';
import { createRateLimiter } from './server/middleware/rateLimit';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const SITE_CONFIG_FILE = path.resolve(__dirname, 'data', 'site-config.json');
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');

function getMapsApiKey(): string {
  return (
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    ''
  ).trim();
}

const groupOrderStore = createGroupOrderStore(__dirname);
const groupOrdersByTenant = new Map<string, Map<string, ServerGroupOrder>>();

async function getTenantGroupOrders(tenantId: string): Promise<Map<string, ServerGroupOrder>> {
  const key = tenantId.trim().toLowerCase();
  let map = groupOrdersByTenant.get(key);
  if (!map) {
    map = await groupOrderStore.readAllForTenant(key);
    groupOrdersByTenant.set(key, map);
  }
  return map;
}

async function readSiteConfig(): Promise<Record<string, unknown> | null> {
  const parsed = await readJsonSafe<Record<string, unknown> | null>(SITE_CONFIG_FILE, null);
  return parsed && typeof parsed === 'object' ? parsed : null;
}

async function writeSiteConfig(config: Record<string, unknown>): Promise<void> {
  await writeJsonAtomic(SITE_CONFIG_FILE, config);
}

function generateGroupCode(map: Map<string, ServerGroupOrder>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  const code = `KJ-${suffix}`;
  return map.has(code) ? generateGroupCode(map) : code;
}

async function removeBorderBackgroundRgba(
  inputBuffer: Buffer,
  tolerance: number
): Promise<{ pngBuffer: Buffer; width: number; height: number }> {
  const { data, info } = await sharp(inputBuffer)
    .rotate()
    .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const width = info.width;
  const height = info.height;
  const out = Buffer.from(data);

  if (tolerance > 0 && width > 4 && height > 4) {
    const corners = [
      0,
      (width - 1) * 4,
      (height - 1) * width * 4,
      ((height - 1) * width + (width - 1)) * 4,
    ];
    let bgR = 0;
    let bgG = 0;
    let bgB = 0;
    let count = 0;
    for (const idx of corners) {
      if (out[idx + 3] > 20) {
        bgR += out[idx];
        bgG += out[idx + 1];
        bgB += out[idx + 2];
        count++;
      }
    }

    if (count > 0) {
      bgR = Math.round(bgR / count);
      bgG = Math.round(bgG / count);
      bgB = Math.round(bgB / count);
      const maxDist = Math.max(8, Math.min(140, tolerance * 2.4));

      const visited = new Uint8Array(width * height);
      const queue = new Int32Array(width * height);
      let head = 0;
      let tail = 0;

      const pushIfBg = (x: number, y: number) => {
        const p = y * width + x;
        if (visited[p]) return;
        const idx = p * 4;
        const dr = out[idx] - bgR;
        const dg = out[idx + 1] - bgG;
        const db = out[idx + 2] - bgB;
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);
        if (out[idx + 3] < 24 || dist <= maxDist) {
          visited[p] = 1;
          queue[tail++] = p;
        }
      };

      for (let x = 0; x < width; x++) {
        pushIfBg(x, 0);
        pushIfBg(x, height - 1);
      }
      for (let y = 0; y < height; y++) {
        pushIfBg(0, y);
        pushIfBg(width - 1, y);
      }

      while (head < tail) {
        const p = queue[head++];
        const idx = p * 4;
        out[idx + 3] = 0;
        const x = p % width;
        const y = (p - x) / width;
        if (x > 0) pushIfBg(x - 1, y);
        if (x < width - 1) pushIfBg(x + 1, y);
        if (y > 0) pushIfBg(x, y - 1);
        if (y < height - 1) pushIfBg(x, y + 1);
      }
    }
  }

  const pngBuffer = await sharp(out, {
    raw: { width, height, channels: 4 },
  })
    .png({ compressionLevel: 9 })
    .toBuffer();

  return { pngBuffer, width, height };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const httpServer = http.createServer(app);
  await fs.mkdir(path.join(UPLOADS_DIR, 'products'), { recursive: true });
  await fs.mkdir(path.join(UPLOADS_DIR, 'wifi'), { recursive: true });
  await fs.mkdir(path.join(UPLOADS_DIR, 'qris'), { recursive: true });
  await fs.mkdir(path.join(UPLOADS_DIR, 'attendance'), { recursive: true });

  app.use(express.json({ limit: '16mb' }));
  app.use('/uploads', express.static(UPLOADS_DIR));

  // Production-grade sliding-window rate limits on public & auth mutation endpoints
  app.use('/api/staff-auth/login', createRateLimiter({ bucket: 'auth-login', windowMs: 60_000, maxRequests: 40 }));
  app.post('/api/staff-auth/claim-owner', createRateLimiter({ bucket: 'owner-claim', windowMs: 60_000, maxRequests: 10 }));
  app.post('/api/platform/leads', createRateLimiter({ bucket: 'public-leads', windowMs: 60_000, maxRequests: 30 }));
  app.use('/api/commerce/carts', createRateLimiter({ bucket: 'commerce-carts', windowMs: 60_000, maxRequests: 180 }));
  app.use('/api/chat', createRateLimiter({ bucket: 'live-chat', windowMs: 60_000, maxRequests: 120 }));

  const allowedOrigins = new Set(
    (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  if (process.env.APP_URL) {
    try {
      allowedOrigins.add(new URL(process.env.APP_URL).origin);
    } catch {
      // ignore invalid APP_URL
    }
  }
  app.use((req, res, next) => {
    const origin = String(req.headers.origin || '').trim();
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, X-Order-Number, X-Sender-Uid, X-Koji-Tenant-Id, X-Koji-Tenant-Slug, X-Cart-Token, X-Tracking-Token, X-Guest-Session');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  // Production healthcheck endpoint for Dokploy / Docker / uptime monitors
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      status: 'healthy',
      uptimeSec: Math.round(process.uptime()),
      sseClients: getLiveClientCount(),
      ts: Date.now(),
    });
  });

  const staffAuth = createStaffAuthModule(__dirname);
  staffAuth.registerRoutes(app);
  const platformStore = registerPlatformRoutes(
    app,
    __dirname,
    staffAuth.resolveAuthenticatedCaller,
    staffAuth.verifyCsrfForCookieMutation,
    staffAuth.provisionTenantUser
  );
  const ecosystemStore = registerEcosystemRoutes(
    app,
    __dirname,
    platformStore,
    staffAuth.resolveAuthenticatedCaller,
    staffAuth.verifyCsrfForCookieMutation
  );
  registerEnterpriseDomainRoutes(
    app,
    __dirname,
    platformStore,
    staffAuth.resolveAuthenticatedCaller,
    staffAuth.verifyCsrfForCookieMutation
  );
  registerBackofficeV3Routes(
    app,
    __dirname,
    platformStore,
    staffAuth.resolveAuthenticatedCaller,
    staffAuth.verifyCsrfForCookieMutation
  );
  const commerceStore = registerCommerceRoutes(
    app,
    __dirname,
    platformStore,
    staffAuth.resolveAuthenticatedCaller,
    staffAuth.verifyCsrfForCookieMutation,
    ecosystemStore
  );
  registerLiveStreamRoute(app, staffAuth.resolveAuthenticatedCaller, async (tenantOrSlug) => {
    const clean = tenantOrSlug.trim().toLowerCase();
    const list = await platformStore.listTenants();
    const found = list.find((t) => t.id === clean || t.slug.toLowerCase() === clean);
    return found ? { id: found.id, status: found.status } : null;
  });

  // Authoritative public host / subdomain / slug resolver (NO substring matching, NO silent fallback)
  app.get('/api/public/resolve-tenant', async (req, res) => {
    try {
      const explicitSlug = String(req.query.slug || req.headers['x-koji-tenant-slug'] || '').trim();
      const rawHost = String(req.query.host || req.headers['x-forwarded-host'] || req.headers.host || '').trim();

      // Check platform host separation first when resolving by Host header
      if (!explicitSlug && rawHost) {
        const cleanHost = rawHost.split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
        if (cleanHost && cleanHost !== 'localhost' && cleanHost !== '127.0.0.1' && cleanHost !== '[::1]') {
          const tenants = await platformStore.listTenants();
          const customDomainMap: Record<string, string> = {};
          for (const t of tenants) {
            const cfg = await ecosystemStore.getStorefrontConfig(t.id);
            const cfgDomain = String(cfg.domain || '').trim().toLowerCase().replace(/:\d+$/, '');
            if (cfgDomain) customDomainMap[cfgDomain] = t.id;
          }
          const decision = resolveHostRoute({ rawHost: cleanHost, tenants, customDomainMap });
          if (decision.kind === 'platform') {
            res.json({ resolved: true, kind: 'platform', host: decision.host });
            return;
          }
        }
      }

      const ctx = await resolvePublicTenantContext(req, platformStore, ecosystemStore);
      const storefront = await ecosystemStore.getStorefrontConfig(ctx.tenantId);
      res.json({
        resolved: true,
        kind: 'tenant',
        tenantId: ctx.tenantId,
        tenantSlug: ctx.tenantSlug,
        status: ctx.tenantStatus,
        source: ctx.resolutionSource,
        storefront: {
          brandName: storefront.brandName,
          tagline: storefront.tagline,
          primaryColor: storefront.primaryColor,
          domain: storefront.domain,
          kioskEnabled: storefront.kioskEnabled,
          customerDisplayEnabled: storefront.customerDisplayEnabled,
        },
      });
    } catch (err) {
      if (err instanceof AuthorizationError) {
        res.status(err.statusCode).json({ resolved: false, error: err.message, code: err.code });
        return;
      }
      res.status(500).json({ resolved: false, error: 'Failed to resolve tenant.' });
    }
  });

  // Bind authoritative AsyncLocalStorage TenantContext for ALL operational/legacy API routes
  app.use(
    createTenantIsolationMiddleware({
      platformStore,
      ecosystemStore,
      resolveStaffCaller: staffAuth.resolveAuthenticatedCaller,
      resolveMemberTenantId: (req) => resolveMemberTokenFromRequest(req)?.tenantId || null,
    })
  );
  const notificationStore = createNotificationStore(
    __dirname,
    staffAuth.resolveAuthenticatedCaller,
    staffAuth.verifyCsrfForCookieMutation
  );
  notificationStore.registerRoutes(app);
  registerOpsStoreRoutes(
    app,
    __dirname,
    staffAuth.resolveAuthenticatedCaller,
    staffAuth.verifyCsrfForCookieMutation
  );
  registerMemberStoreRoutes(
    app,
    __dirname,
    staffAuth.resolveAuthenticatedCaller,
    staffAuth.verifyCsrfForCookieMutation
  );
  registerBackofficeStoreRoutes(
    app,
    __dirname,
    staffAuth.resolveAuthenticatedCaller,
    staffAuth.verifyCsrfForCookieMutation
  );
  registerErpStoreRoutes(
    app,
    __dirname,
    staffAuth.resolveAuthenticatedCaller,
    staffAuth.verifyCsrfForCookieMutation
  );
  registerChatStoreRoutes(
    app,
    __dirname,
    staffAuth.resolveAuthenticatedCaller,
    staffAuth.verifyCsrfForCookieMutation,
    notificationStore,
    (tid) => commerceStore.isLiveChatEnabled(tid)
  );
  registerKnowledgeStoreRoutes(
    app,
    __dirname,
    staffAuth.resolveAuthenticatedCaller,
    staffAuth.verifyCsrfForCookieMutation
  );

  // Admin PNG cutout upload endpoint
  app.post('/api/products/process-png', async (req, res) => {
    const caller = await staffAuth.resolveAuthenticatedCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk mengunggah gambar menu.' });
      return;
    }
    if (!staffAuth.verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    try {
      const imageDataUrl = String(req.body?.imageDataUrl || '');
      const rawSlug = String(req.body?.slug || 'menu').trim().toLowerCase();
      const slug = rawSlug.replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'menu';
      const tolerance = Math.max(0, Math.min(80, Number(req.body?.tolerance ?? 28)));
      const refineExistingAlpha = Boolean(req.body?.refineExistingAlpha);

      const match = imageDataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        res.status(400).json({ error: 'Format data gambar harus PNG, JPG, atau WEBP base64.' });
        return;
      }

      const rawBuffer = Buffer.from(match[2], 'base64');
      if (rawBuffer.byteLength > 10 * 1024 * 1024) {
        res.status(413).json({ error: 'Ukuran gambar maksimal 10 MB.' });
        return;
      }

      const result = refineExistingAlpha
        ? await (async () => {
            const { data, info } = await sharp(rawBuffer)
              .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
              .png({ compressionLevel: 9 })
              .toBuffer({ resolveWithObject: true });
            return { pngBuffer: data, width: info.width, height: info.height };
          })()
        : await removeBorderBackgroundRgba(rawBuffer, tolerance);

      const tenantSegment = assertValidTenantId(getActiveRequestTenantId() || 'tenant-koji-space');
      const tenantUploadDir = path.resolve(UPLOADS_DIR, tenantSegment, 'products');
      await fs.mkdir(tenantUploadDir, { recursive: true });
      const fileName = `${slug}-${Date.now().toString(36)}.png`;
      const targetPath = path.resolve(tenantUploadDir, fileName);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Path upload tidak valid.' });
        return;
      }

      await fs.writeFile(targetPath, result.pngBuffer);
      res.json({
        ok: true,
        imageUrl: `/uploads/${tenantSegment}/products/${fileName}`,
        width: result.width,
        height: result.height,
        sizeBytes: result.pngBuffer.byteLength,
      });
    } catch {
      res.status(500).json({ error: 'Gagal memproses PNG di server.' });
    }
  });

  // Admin Wi-Fi QR image upload endpoint
  app.post('/api/settings/wifi-qr', async (req, res) => {
    const caller = await staffAuth.resolveAuthenticatedCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk mengunggah QR Wi-Fi.' });
      return;
    }
    if (caller.role !== 'owner' && caller.role !== 'manager') {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat mengunggah QR Wi-Fi.' });
      return;
    }
    if (!staffAuth.verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    try {
      const imageDataUrl = String(req.body?.imageDataUrl || '');
      const match = imageDataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        res.status(400).json({ error: 'Format gambar QR harus PNG, JPG, atau WEBP.' });
        return;
      }

      const rawBuffer = Buffer.from(match[2], 'base64');
      if (rawBuffer.byteLength > 8 * 1024 * 1024) {
        res.status(413).json({ error: 'Ukuran QR Wi-Fi maksimal 8 MB.' });
        return;
      }

      const processed = await sharp(rawBuffer)
        .rotate()
        .resize(720, 720, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
        .png({ compressionLevel: 9 })
        .toBuffer();

      const tenantSegment = assertValidTenantId(getActiveRequestTenantId() || 'tenant-koji-space');
      const tenantWifiDir = path.resolve(UPLOADS_DIR, tenantSegment, 'wifi');
      await fs.mkdir(tenantWifiDir, { recursive: true });
      const fileName = `wifi-qr-${Date.now().toString(36)}.png`;
      const targetPath = path.resolve(tenantWifiDir, fileName);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Path upload tidak valid.' });
        return;
      }

      await fs.writeFile(targetPath, processed);
      res.json({ ok: true, imageUrl: `/uploads/${tenantSegment}/wifi/${fileName}` });
    } catch {
      res.status(500).json({ error: 'Gagal menyimpan QR Wi-Fi di server.' });
    }
  });

  // Staff attendance selfie, cleaning area proof, checklist evidence, and issue photo upload
  app.post('/api/backoffice/attendance-photo', async (req, res) => {
    const caller = await staffAuth.resolveAuthenticatedCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk mengunggah foto bukti.' });
      return;
    }
    if (!staffAuth.verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    try {
      const imageDataUrl = String(req.body?.imageDataUrl || '');
      const kindRaw = String(req.body?.kind || 'cleaning').replace(/[^a-z0-9_-]/gi, '').slice(0, 24) || 'cleaning';
      const match = imageDataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        res.status(400).json({ error: 'Format foto harus PNG, JPG, atau WEBP.' });
        return;
      }

      const rawBuffer = Buffer.from(match[2], 'base64');
      if (rawBuffer.byteLength > 8 * 1024 * 1024) {
        res.status(413).json({ error: 'Ukuran foto maksimal 8 MB.' });
        return;
      }

      const processed = await sharp(rawBuffer)
        .rotate()
        .resize(1080, 1080, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 82, mozjpeg: true })
        .toBuffer();

      const tenantSegment = assertValidTenantId(getActiveRequestTenantId() || 'tenant-koji-space');
      const tenantAttDir = path.resolve(UPLOADS_DIR, tenantSegment, 'attendance');
      await fs.mkdir(tenantAttDir, { recursive: true });
      const suffix = crypto.randomBytes(4).toString('hex');
      const fileName = `att-${kindRaw}-${Date.now().toString(36)}-${suffix}.jpg`;
      const targetPath = path.resolve(tenantAttDir, fileName);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Path upload tidak valid.' });
        return;
      }

      await fs.writeFile(targetPath, processed);
      res.json({ ok: true, imageUrl: `/uploads/${tenantSegment}/attendance/${fileName}` });
    } catch {
      res.status(500).json({ error: 'Gagal menyimpan foto bukti di server.' });
    }
  });

  // Admin static QRIS image upload endpoint (owner/manager only; QRIS statis ditampilkan ke customer)
  app.post('/api/settings/qris-static', async (req, res) => {
    const caller = await staffAuth.resolveAuthenticatedCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk mengunggah QRIS statis.' });
      return;
    }
    if (caller.role !== 'owner' && caller.role !== 'manager') {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat mengunggah QRIS statis.' });
      return;
    }
    if (!staffAuth.verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    try {
      const imageDataUrl = String(req.body?.imageDataUrl || '');
      const match = imageDataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        res.status(400).json({ error: 'Format gambar QRIS harus PNG, JPG, atau WEBP.' });
        return;
      }

      const rawBuffer = Buffer.from(match[2], 'base64');
      if (rawBuffer.byteLength > 8 * 1024 * 1024) {
        res.status(413).json({ error: 'Ukuran gambar QRIS maksimal 8 MB.' });
        return;
      }

      // QRIS asli tidak boleh di-crop/diskalakan agresif: simpan apa adanya (rotate saja),
      // dibatasi 1200px sisi terpanjang agar ringan dimuat storefront.
      const processed = await sharp(rawBuffer)
        .rotate()
        .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
        .png({ compressionLevel: 9 })
        .toBuffer();

      const fileName = `qris-static-${Date.now().toString(36)}.png`;
      const tenantSegment = assertValidTenantId(getActiveRequestTenantId() || 'tenant-koji-space');
      const tenantQrisDir = path.resolve(UPLOADS_DIR, tenantSegment, 'qris');
      await fs.mkdir(tenantQrisDir, { recursive: true });
      const targetPath = path.resolve(tenantQrisDir, fileName);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Path upload tidak valid.' });
        return;
      }

      await fs.writeFile(targetPath, processed);
      res.json({ ok: true, imageUrl: `/uploads/${tenantSegment}/qris/${fileName}` });
    } catch {
      res.status(500).json({ error: 'Gagal menyimpan gambar QRIS di server.' });
    }
  });

  // Back Office CMS Site Config persistence
  app.get('/api/site-config', async (_req, res) => {
    const config = await readSiteConfig();
    res.json({ config });
  });

  app.put('/api/site-config', async (req, res) => {
    const caller = await staffAuth.resolveAuthenticatedCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk menyimpan perubahan katalog & tampilan.' });
      return;
    }
    if (caller.role !== 'owner' && caller.role !== 'manager') {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat mengubah katalog & tampilan website.' });
      return;
    }
    if (!staffAuth.verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const incoming = req.body?.config;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      res.status(400).json({ error: 'Format konfigurasi Back Office tidak valid.' });
      return;
    }
    try {
      await writeSiteConfig(incoming as Record<string, unknown>);
      broadcastLiveEvent('site-config:updated', { reason: 'admin_save', by: caller.email });
      res.json({ config: incoming });
    } catch {
      res.status(500).json({ error: 'Gagal menyimpan konfigurasi ke server.' });
    }
  });

  app.post('/api/site-config/reset', async (req, res) => {
    const caller = await staffAuth.resolveAuthenticatedCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk mereset konfigurasi.' });
      return;
    }
    if (caller.role !== 'owner') {
      res.status(403).json({ error: 'Hanya Owner yang dapat mereset konfigurasi CMS.' });
      return;
    }
    if (!staffAuth.verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    try {
      const activeTenantId = getActiveRequestTenantId();
      if (activeTenantId) {
        await deleteTenantAuthoritativeStore(SITE_CONFIG_FILE, activeTenantId);
      } else {
        await fs.unlink(SITE_CONFIG_FILE).catch(() => undefined);
      }
      broadcastLiveEvent('site-config:updated', { reason: 'admin_reset', by: caller.email });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Gagal mereset konfigurasi server.' });
    }
  });

  // Group Order collaboration endpoints (tenant-isolated store + SSE live broadcast)
  app.post('/api/group-orders', async (req, res) => {
    const activeTenantId = getActiveRequestTenantId();
    if (!activeTenantId) {
      res.status(400).json({ error: 'Verified tenant context is required for group orders.' });
      return;
    }
    const groupOrders = await getTenantGroupOrders(activeTenantId);
    const groupName = String(req.body?.groupName || '').trim().slice(0, 60) || 'Group Order';
    const hostName = String(req.body?.hostName || '').trim().slice(0, 40) || 'Host';
    const fulfillmentLabel = String(req.body?.fulfillmentLabel || '').trim().slice(0, 80) || 'Dine In';

    const code = generateGroupCode(groupOrders);
    const session: ServerGroupOrder = {
      code,
      groupName,
      hostName,
      fulfillmentLabel,
      status: 'Open',
      createdAt: Date.now(),
      items: [],
    };
    groupOrders.set(code, session);
    await groupOrderStore.saveAllForTenant(groupOrders, activeTenantId);
    broadcastLiveEvent('group-orders:updated', { code, action: 'created' }, { tenantId: activeTenantId });
    res.status(201).json({ session });
  });

  app.get('/api/group-orders/:code', async (req, res) => {
    const activeTenantId = getActiveRequestTenantId();
    if (!activeTenantId) {
      res.status(400).json({ error: 'Verified tenant context is required.' });
      return;
    }
    const groupOrders = await getTenantGroupOrders(activeTenantId);
    const code = String(req.params.code || '').trim().toUpperCase();
    const session = groupOrders.get(code);
    if (!session) {
      res.status(404).json({ error: `Room Group Order "${code}" belum ditemukan atau sudah berakhir.` });
      return;
    }
    res.json({ session });
  });

  app.post('/api/group-orders/:code/items', async (req, res) => {
    const activeTenantId = getActiveRequestTenantId();
    if (!activeTenantId) {
      res.status(400).json({ error: 'Verified tenant context is required.' });
      return;
    }
    const groupOrders = await getTenantGroupOrders(activeTenantId);
    const code = String(req.params.code || '').trim().toUpperCase();
    const session = groupOrders.get(code);
    if (!session) {
      res.status(404).json({ error: 'Room Group Order tidak ditemukan.' });
      return;
    }
    if (session.status !== 'Open') {
      res.status(400).json({ error: 'Group Order ini sudah di-checkout.' });
      return;
    }

    const body = req.body || {};
    const participantName = String(body.participantName || 'Teman').trim().slice(0, 32) || 'Teman';
    const productId = String(body.productId || '').trim();
    const name = String(body.name || '').trim();
    const unitPrice = Number(body.unitPrice);
    const quantity = Math.max(1, Math.min(20, Number(body.quantity) || 1));

    if (!productId || !name || !Number.isFinite(unitPrice) || unitPrice <= 0) {
      res.status(400).json({ error: 'Data menu tidak valid.' });
      return;
    }

    const existing = session.items.find(
      (i) =>
        i.productId === productId &&
        i.participantName.toLowerCase() === participantName.toLowerCase() &&
        i.iceLevel === body.iceLevel &&
        i.sugarLevel === body.sugarLevel &&
        (i.notes || '') === (body.notes || '')
    );

    if (existing) {
      existing.quantity += quantity;
    } else {
      session.items.push({
        id: `gi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId,
        name,
        image: typeof body.image === 'string' ? body.image : undefined,
        cupTint: typeof body.cupTint === 'string' ? body.cupTint : '#153B2C',
        unitPrice,
        quantity,
        participantName,
        iceLevel: body.iceLevel,
        sugarLevel: body.sugarLevel,
        notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 100) : undefined,
      });
    }

    await groupOrderStore.saveAllForTenant(groupOrders, activeTenantId);
    broadcastLiveEvent('group-orders:updated', { code, action: 'item_added' }, { tenantId: activeTenantId });
    res.json({ session });
  });

  app.patch('/api/group-orders/:code/items/:itemId', async (req, res) => {
    const activeTenantId = getActiveRequestTenantId();
    if (!activeTenantId) {
      res.status(400).json({ error: 'Verified tenant context is required.' });
      return;
    }
    const groupOrders = await getTenantGroupOrders(activeTenantId);
    const code = String(req.params.code || '').trim().toUpperCase();
    const itemId = String(req.params.itemId || '');
    const session = groupOrders.get(code);
    if (!session) {
      res.status(404).json({ error: 'Room Group Order tidak ditemukan.' });
      return;
    }
    const delta = Number(req.body?.delta || 0);
    session.items = session.items
      .map((item) => (item.id === itemId ? { ...item, quantity: item.quantity + delta } : item))
      .filter((item) => item.quantity > 0);
    await groupOrderStore.saveAllForTenant(groupOrders, activeTenantId);
    broadcastLiveEvent('group-orders:updated', { code, action: 'item_updated' }, { tenantId: activeTenantId });
    res.json({ session });
  });

  app.delete('/api/group-orders/:code/items/:itemId', async (req, res) => {
    const activeTenantId = getActiveRequestTenantId();
    if (!activeTenantId) {
      res.status(400).json({ error: 'Verified tenant context is required.' });
      return;
    }
    const groupOrders = await getTenantGroupOrders(activeTenantId);
    const code = String(req.params.code || '').trim().toUpperCase();
    const itemId = String(req.params.itemId || '');
    const session = groupOrders.get(code);
    if (!session) {
      res.status(404).json({ error: 'Room Group Order tidak ditemukan.' });
      return;
    }
    session.items = session.items.filter((item) => item.id !== itemId);
    await groupOrderStore.saveAllForTenant(groupOrders, activeTenantId);
    broadcastLiveEvent('group-orders:updated', { code, action: 'item_deleted' }, { tenantId: activeTenantId });
    res.json({ session });
  });

  app.post('/api/group-orders/:code/checkout', async (req, res) => {
    const activeTenantId = getActiveRequestTenantId();
    if (!activeTenantId) {
      res.status(400).json({ error: 'Verified tenant context is required.' });
      return;
    }
    const groupOrders = await getTenantGroupOrders(activeTenantId);
    const code = String(req.params.code || '').trim().toUpperCase();
    const session = groupOrders.get(code);
    if (!session) {
      res.status(404).json({ error: 'Room Group Order tidak ditemukan.' });
      return;
    }
    const requestedOrderId = String(req.body?.orderId || '').trim() || undefined;
    if (session.status === 'CheckedOut') {
      if (requestedOrderId && session.orderId && requestedOrderId !== session.orderId) {
        res.status(409).json({
          error: `Group Order ini sudah di-checkout dengan pesanan ${session.orderId}.`,
          orderId: session.orderId,
        });
        return;
      }
      res.json({ session, duplicate: true });
      return;
    }
    session.status = 'CheckedOut';
    session.orderId = requestedOrderId;
    await groupOrderStore.saveAllForTenant(groupOrders, activeTenantId);
    broadcastLiveEvent('group-orders:updated', { code, action: 'checked_out' }, { tenantId: activeTenantId });
    res.json({ session });
  });

  // Server-side Reverse Geocoding proxy (avoids browser CORS trap CF1)
  app.get('/api/maps/reverse', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Invalid latitude or longitude coordinates.' });
      return;
    }

    const apiKey = getMapsApiKey();
    if (!apiKey) {
      res.status(503).json({
        error: 'Maps API key not configured on server.',
        fallbackAddress: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      });
      return;
    }

    try {
      const url = new URL('https://geocode.googleapis.com/v4/geocode/location');
      url.searchParams.append('location.latitude', String(lat));
      url.searchParams.append('location.longitude', String(lng));
      url.searchParams.append('languageCode', 'id');
      url.searchParams.append('regionCode', 'ID');

      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'results.placeId,results.formattedAddress,results.addressComponents',
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
      });

      if (response.status === 429) {
        res.status(429).json({
          error: 'Google Maps quota exceeded.',
          quotaExceeded: true,
        });
        return;
      }

      const data = await response.json().catch(() => null) as {
        results?: Array<{
          placeId?: string;
          formattedAddress?: string;
        }>;
        error?: { status?: string; message?: string };
      } | null;

      if (data?.error?.status === 'RESOURCE_EXHAUSTED') {
        res.status(429).json({
          error: data.error.message || 'Quota exceeded.',
          quotaExceeded: true,
        });
        return;
      }

      if (response.ok && data?.results && data.results.length > 0) {
        res.json({
          formattedAddress: data.results[0].formattedAddress,
          placeId: data.results[0].placeId,
        });
        return;
      }

      // Fallback to standard Geocoding v3 REST endpoint if v4 isn't active on the key
      const fallbackUrl = new URL('https://maps.googleapis.com/maps/api/geocode/json');
      fallbackUrl.searchParams.append('latlng', `${lat},${lng}`);
      fallbackUrl.searchParams.append('language', 'id');
      fallbackUrl.searchParams.append('region', 'id');
      fallbackUrl.searchParams.append('key', apiKey);

      const fallbackRes = await fetch(fallbackUrl.toString());
      if (fallbackRes.status === 429) {
        res.status(429).json({ error: 'Google Maps quota exceeded.', quotaExceeded: true });
        return;
      }
      const fallbackData = await fallbackRes.json().catch(() => null) as {
        status?: string;
        results?: Array<{ formatted_address?: string; place_id?: string }>;
      } | null;

      if (fallbackData?.status === 'OVER_QUERY_LIMIT') {
        res.status(429).json({ error: 'Google Maps quota exceeded.', quotaExceeded: true });
        return;
      }

      if (fallbackRes.ok && fallbackData?.results && fallbackData.results.length > 0) {
        res.json({
          formattedAddress: fallbackData.results[0].formatted_address,
          placeId: fallbackData.results[0].place_id,
        });
        return;
      }

      res.json({
        formattedAddress: `Titik Peta (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
      });
    } catch {
      res.status(502).json({
        error: 'Unable to reverse geocode coordinates.',
        fallbackAddress: `Titik Peta (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    // Self-destruct any stale PWA Service Worker cached on usekoji.rawdigital.tech
    app.get('/sw.js', (req, res, next) => {
      const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
        .split(':')[0]
        .toLowerCase();
      if (host === 'usekoji.rawdigital.tech') {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
        res.send(
          `self.addEventListener('install', () => self.skipWaiting());\n` +
            `self.addEventListener('activate', (e) => { e.waitUntil((async () => { const keys = await caches.keys(); await Promise.all(keys.map((k) => caches.delete(k))); await self.registration.unregister(); const clients = await self.clients.matchAll({ type: 'window' }); clients.forEach((c) => c.navigate(c.url)); })()); });\n`
        );
        return;
      }
      next();
    });

    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const enableHmr = process.env.ENABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: enableHmr ? { server: httpServer } : false,
        ws: enableHmr ? undefined : false,
      },
      appType: 'spa',
    });

    if (!enableHmr) {
      app.get('/@vite-plugin-pwa/pwa-entry-point-loaded', (_req, res) => {
        res.type('application/javascript').send('export default function registerDevSW() {}\n');
      });

      app.get('/@vite/client', (req, res, next) => {
        const chunks: Buffer[] = [];
        const originalWrite = res.write.bind(res);
        const originalEnd = res.end.bind(res);

        res.write = ((chunk: any, encoding?: any, cb?: any) => {
          if (chunk) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
          }
          if (typeof encoding === 'function') encoding();
          else if (typeof cb === 'function') cb();
          return true;
        }) as typeof res.write;

        res.end = ((chunk?: any, encoding?: any, cb?: any) => {
          if (chunk && typeof chunk !== 'function') {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
          }
          const raw = Buffer.concat(chunks).toString('utf8');
          const patched = raw
            .replace(/transport\.connect\(createHMRHandler\(handleMessage\)\);/g, 'void 0;')
            .replace(/else throw new SendBeforeConnectError\("send was called before connect"\);/g, 'else return;')
            .replace(/else throw new SendBeforeConnectError\("invoke was called before connect"\);/g, 'else return;');
          const buf = Buffer.from(patched, 'utf8');
          res.removeHeader('content-length');
          res.removeHeader('etag');
          res.setHeader('Content-Length', buf.byteLength);
          res.write = originalWrite;
          res.end = originalEnd;
          const callback = typeof chunk === 'function' ? chunk : typeof encoding === 'function' ? encoding : cb;
          return originalEnd(buf, callback);
        }) as typeof res.end;

        vite.middlewares(req, res, next);
      });
    }

    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`KOJI SPACE server running on http://0.0.0.0:${PORT}`);
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}, shutting down gracefully...`);
    closeAllLiveClients();
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 8000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer();
